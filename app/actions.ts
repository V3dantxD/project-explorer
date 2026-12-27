"use server";
import { randomBytes, randomInt, timingSafeEqual } from "crypto";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { hash, verify } from "@/lib/password";
import {
  clearChallengeCookie,
  endSession,
  getChallengeId,
  hashOtp,
  maskEmail,
  requireUser,
  startChallengeCookie,
  startSession,
} from "@/lib/auth";
import { appUtcOffset, envVar } from "@/lib/env";
import { deliverEmail, getEmailProviderStatus, sendOtpEmail } from "@/lib/mail";
import { upload } from "@/lib/upload";

const tries = new Map<string, { n: number; until: number }>();

export async function login(f: FormData) {
  const email = String(f.get("email") || "").toLowerCase().trim();
  const pw = String(f.get("password") || "");
  const now = Date.now(), t = tries.get(email);
  const n = t && t.until > now ? t.n + 1 : 1;
  tries.set(email, { n, until: n === 1 ? now + 9e5 : t!.until });
  if (n > 8) redirect("/super-admin?error=Too many attempts. Try again in 15 minutes");

  let user: Awaited<ReturnType<typeof db.user.findUnique>> = null;
  try {
    user = await db.user.findUnique({ where: { email } });
  } catch (err) {
    console.error("Login database error:", err);
    redirect("/super-admin?error=Database connection failed. Check DATABASE_URL and MongoDB Atlas network access.");
  }
  if (!user || !verify(pw, user.password)) redirect("/super-admin?error=Email or password is incorrect");

  if (user.role === "SUPER_ADMIN") {
    const require2fa = envVar("ADMIN_2FA_ENABLED") === "true" && getEmailProviderStatus().configured;
    if (!require2fa) {
      await clearChallengeCookie();
      await startSession(user.id);
      redirect("/super-admin");
    }

    const challengeId = randomBytes(12).toString("hex");
    const otp = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await db.otpChallenge.deleteMany({ where: { userId: user.id } });
    await db.otpChallenge.create({
      data: {
        id: challengeId,
        userId: user.id,
        email: user.email,
        codeHash: hashOtp(challengeId, otp),
        expiresAt,
      },
    });

    let mailResult = { devFallback: false };
    let mailError = "";
    try {
      mailResult = await sendOtpEmail(user.email, otp);
    } catch (err) {
      console.error("2FA OTP email failed:", err);
      await db.otpChallenge.delete({ where: { id: challengeId } }).catch(() => {});
      mailError = err instanceof Error ? err.message : "Could not send verification email.";
    }
    if (mailError) redirect(`/super-admin?error=${encodeURIComponent(mailError)}`);

    await startChallengeCookie(challengeId);
    const notice = mailResult.devFallback
      ? "Email provider not configured locally — check your server terminal for the OTP code."
      : `Verification code sent to ${maskEmail(user.email)}.`;
    redirect(`/super-admin?step=otp&notice=${encodeURIComponent(notice)}`);
  }

  await clearChallengeCookie();
  await startSession(user.id);
  redirect("/dashboard");
}

export async function verifyOtp(f: FormData) {
  const code = String(f.get("code") || "").replace(/\s+/g, "").trim();
  const challengeId = await getChallengeId();
  if (!challengeId) {
    await clearChallengeCookie();
    redirect("/super-admin?error=Verification session expired. Please sign in again.");
  }

  if (!/^\d{6}$/.test(code)) {
    redirect("/super-admin?step=otp&error=Enter the 6-digit verification code.");
  }

  const challenge = await db.otpChallenge.findUnique({ where: { id: challengeId } });
  if (!challenge || challenge.expiresAt.getTime() < Date.now()) {
    if (challenge) await db.otpChallenge.delete({ where: { id: challenge.id } }).catch(() => {});
    await clearChallengeCookie();
    redirect("/super-admin?error=Verification code expired. Please sign in again.");
  }

  if (challenge.attempts >= 5) {
    await db.otpChallenge.delete({ where: { id: challenge.id } }).catch(() => {});
    await clearChallengeCookie();
    redirect("/super-admin?error=Too many invalid codes. Please sign in again.");
  }

  const expected = Buffer.from(hashOtp(challenge.id, code), "hex");
  const stored = Buffer.from(challenge.codeHash, "hex");
  const matches = expected.length === stored.length && timingSafeEqual(expected, stored);

  if (!matches) {
    const nextAttempts = challenge.attempts + 1;
    if (nextAttempts >= 5) {
      await db.otpChallenge.delete({ where: { id: challenge.id } }).catch(() => {});
      await clearChallengeCookie();
      redirect("/super-admin?error=Too many invalid codes. Please sign in again.");
    }
    await db.otpChallenge.update({ where: { id: challenge.id }, data: { attempts: nextAttempts } });
    redirect("/super-admin?step=otp&error=Incorrect verification code. Try again.");
  }

  const user = await db.user.findUnique({ where: { id: challenge.userId } });
  await db.otpChallenge.deleteMany({ where: { userId: challenge.userId } });
  await clearChallengeCookie();

  if (!user || user.role !== "SUPER_ADMIN") {
    redirect("/super-admin?error=Account not authorized.");
  }

  await startSession(user.id);
  redirect("/super-admin");
}

export async function resendOtp() {
  const challengeId = await getChallengeId();
  if (!challengeId) {
    await clearChallengeCookie();
    redirect("/super-admin?error=Verification session expired. Please sign in again.");
  }

  const challenge = await db.otpChallenge.findUnique({ where: { id: challengeId } });
  if (!challenge || challenge.expiresAt.getTime() < Date.now()) {
    if (challenge) await db.otpChallenge.delete({ where: { id: challenge.id } }).catch(() => {});
    await clearChallengeCookie();
    redirect("/super-admin?error=Verification code expired. Please sign in again.");
  }

  if (challenge.resends >= 3) {
    await db.otpChallenge.delete({ where: { id: challenge.id } }).catch(() => {});
    await clearChallengeCookie();
    redirect("/super-admin?error=Resend limit reached. Please sign in again.");
  }

  if (Date.now() - challenge.lastSentAt.getTime() < 30_000) {
    redirect("/super-admin?step=otp&error=Please wait 30 seconds before requesting another code.");
  }

  const otp = String(randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await db.otpChallenge.update({
    where: { id: challenge.id },
    data: {
      codeHash: hashOtp(challenge.id, otp),
      attempts: 0,
      resends: challenge.resends + 1,
      lastSentAt: new Date(),
      expiresAt,
    },
  });

  let mailResult = { devFallback: false };
  let mailError = "";
  try {
    mailResult = await sendOtpEmail(challenge.email, otp);
  } catch (err) {
    console.error("Resend 2FA OTP failed:", err);
    mailError = err instanceof Error ? err.message : "Could not resend verification email.";
  }
  if (mailError) redirect(`/super-admin?step=otp&error=${encodeURIComponent(mailError)}`);

  await startChallengeCookie(challenge.id);
  const notice = mailResult.devFallback
    ? "New code logged to your server terminal."
    : `A new verification code was sent to ${maskEmail(challenge.email)}.`;
  redirect(`/super-admin?step=otp&notice=${encodeURIComponent(notice)}`);
}

export async function cancelOtp() {
  const challengeId = await getChallengeId();
  if (challengeId) {
    await db.otpChallenge.delete({ where: { id: challengeId } }).catch(() => {});
  }
  await clearChallengeCookie();
  redirect("/super-admin");
}

export async function logout() {
  await endSession();
  await clearChallengeCookie();
  redirect("/super-admin");
}

export async function sendTestEmail() {
  const admin = await requireUser(true);
  let notice = "";
  let error = "";
  try {
    const res = await deliverEmail({
      to: admin.email,
      subject: "Project Explorer — Test Email Delivery",
      text: `Email delivery is working for ${admin.email}.`,
      html: `<p>Email delivery is configured and working for <strong>${admin.email}</strong>.</p>`,
    });
    notice = res.devFallback
      ? "Email provider not configured yet — test output logged to server terminal."
      : `Test email sent to ${admin.email}.`;
  } catch (err) {
    error = err instanceof Error ? err.message : "Test email failed.";
  }
  redirect(
    error
      ? `/super-admin?error=${encodeURIComponent(error)}`
      : `/super-admin?notice=${encodeURIComponent(notice)}`,
  );
}

export async function manageHost(f: FormData) {
  const admin = await requireUser(true);
  const intent = String(f.get("intent") || "");
  if (intent === "create") {
    const email = String(f.get("email") || "").toLowerCase().trim();
    const password = String(f.get("password") || "");
    if (!z.string().email().safeParse(email).success || password.length < 8) {
      redirect("/super-admin?error=Use a valid email and an 8+ character password");
    }
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) redirect("/super-admin?error=That email already has access");
    await db.user.create({ data: { email, password: hash(password), role: "EVENT_HOST" } });
  }
  if (intent === "revoke") {
    const id = String(f.get("id") || "");
    const target = /^[a-f\d]{24}$/i.test(id) ? await db.user.findUnique({ where: { id } }) : null;
    if (target && target.role === "EVENT_HOST") {
      await db.event.updateMany({ where: { hostId: id }, data: { hostId: admin.id } });
      await db.user.delete({ where: { id } });
    }
  }
  revalidatePath("/super-admin");
  redirect("/super-admin");
}

const text = z.string().trim().min(1).max(5000);
const httpsUrl = z.string().url().startsWith("https://");
const imageSrc = z
  .string()
  .trim()
  .refine((v) => v.startsWith("/api/images/") || httpsUrl.safeParse(v).success, "Invalid image");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);
const schema = z.object({
  title: text,
  category: text,
  shortDescription: text,
  description: text,
  location: text,
  startDate: date,
  endDate: date,
  startTime: time,
  endTime: time,
  registrationStart: text,
  registrationEnd: text,
  coverImage: imageSrc,
  organizerName: text,
  organizerEmail: z.string().email(),
  organizerInstagram: z.string().regex(/^@?[\w.]{1,30}$/),
  details: z.string().max(5000),
  faqs: z.string().max(5000),
  ctaLabel: z.string().max(40),
  mapUrl: z.union([z.literal(""), httpsUrl]),
  maxParticipants: z.coerce.number().int().min(1).max(10000).default(20),
  selectionCount: z.coerce.number().int().min(1).max(10000).default(10),
  confirmationDeadlineHours: z.coerce.number().int().min(1).max(720).default(24),
  feeAmount: z.coerce.number().int().min(0).max(500000).default(0),
  bookingStatus: z.enum(["OPEN", "CLOSED", "FULL"]).default("OPEN"),
  paymentInstructions: z.string().max(3000).default(""),
});

export async function saveEvent(f: FormData) {
  const user = await requireUser();
  const admin = user.role === "SUPER_ADMIN";
  const back = admin ? "/super-admin" : "/dashboard";
  const id = String(f.get("id") || "");
  const old = id ? await db.event.findUnique({ where: { id } }) : null;
  if (id && (!old || (!admin && (old.hostId !== user.id || ["COMPLETED", "CANCELLED"].includes(old.status))))) {
    redirect("/dashboard?error=You cannot edit that event");
  }

  let uploadErr = "";
  let uploadedCover = "";
  let uploadedQr = "";
  try {
    uploadedCover = await upload(f.get("coverFile"));
    uploadedQr = await upload(f.get("paymentQrFile"));
    const extra = await Promise.all(f.getAll("galleryFiles").map((item) => upload(item)));
    f.set("gallery", [String(f.get("gallery") || ""), ...extra].join("\n"));
  } catch (err) {
    console.error("Image upload failed:", err);
    uploadErr = err instanceof Error ? err.message : "Image upload failed";
  }
  if (uploadErr) redirect(`${back}?error=${encodeURIComponent(uploadErr)}${id ? "&edit=" + id : ""}`);

  if (uploadedCover) {
    f.set("coverImage", uploadedCover);
  } else if (admin) {
    if (old?.coverImage) {
      f.set("coverImage", old.coverImage);
    } else {
      redirect(`${back}?error=${encodeURIComponent("Please upload a cover image from your device")}`);
    }
  } else if (!String(f.get("coverImage") || "").trim() && old?.coverImage) {
    f.set("coverImage", old.coverImage);
  }

  const raw: Record<string, FormDataEntryValue> = {};
  f.forEach((v, k) => {
    raw[k] = v;
  });
  const r = schema.safeParse(raw);
  if (!r.success) redirect(`${back}?error=Check this field: ${r.error.issues[0].path[0] as string}${id ? "&edit=" + id : ""}`);

  const off = appUtcOffset();
  const registrationStart = new Date(r.data.registrationStart + off);
  const registrationEnd = new Date(r.data.registrationEnd + off);
  const gallery = String(f.get("gallery") || "")
    .split(/\s+/)
    .filter((u) => imageSrc.safeParse(u).success);
  if (r.data.endDate < r.data.startDate || !(registrationEnd > registrationStart)) {
    redirect(`${back}?error=End dates must be after start dates${id ? "&edit=" + id : ""}`);
  }
  const status = admin ? "APPROVED" : f.get("intent") === "draft" ? "DRAFT" : "PENDING";
  const bookingEnabled = f.get("bookingEnabled") === "on";
  const waitlistEnabled = f.get("waitlistEnabled") === "on";
  const paymentQrImage = uploadedQr || old?.paymentQrImage || "";
  const hostCanSelect = admin ? f.get("hostCanSelect") === "on" : (old?.hostCanSelect ?? false);

  const data = {
    ...r.data,
    organizerInstagram: r.data.organizerInstagram.replace("@", ""),
    registrationStart,
    registrationEnd,
    gallery,
    bookingEnabled,
    waitlistEnabled,
    paymentQrImage,
    hostCanSelect,
    status: status as "APPROVED" | "DRAFT" | "PENDING",
    rejectionReason: null,
  };
  if (old) await db.event.update({ where: { id }, data });
  else {
    const slug = r.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36);
    await db.event.create({ data: { ...(data as any), slug, hostId: user.id } });
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function moderate(f: FormData) {
  await requireUser(true);
  const id = String(f.get("id")), intent = String(f.get("intent"));
  if (intent === "delete") await db.event.delete({ where: { id } });
  if (intent === "approve") await db.event.updateMany({ where: { id, status: "PENDING" }, data: { status: "APPROVED", rejectionReason: null } });
  if (intent === "reject") await db.event.updateMany({ where: { id, status: "PENDING" }, data: { status: "REJECTED", rejectionReason: String(f.get("reason") || "Not approved") } });
  if (intent === "cancel") await db.event.update({ where: { id }, data: { status: "CANCELLED" } });
  revalidatePath("/", "layout");
}
