"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { hash, verify } from "@/lib/password";
import { endSession, requireUser, startSession } from "@/lib/auth";
import { appUtcOffset } from "@/lib/env";
import { upload } from "@/lib/upload";

const tries = new Map<string, { n: number; until: number }>();

export async function login(f: FormData) {
  const email = String(f.get("email")).toLowerCase().trim(), pw = String(f.get("password"));
  const now = Date.now(), t = tries.get(email);
  const n = t && t.until > now ? t.n + 1 : 1;
  tries.set(email, { n, until: n === 1 ? now + 9e5 : t.until });
  if (n > 8) redirect("/super-admin?error=Too many attempts. Try again in 15 minutes");
  let user: Awaited<ReturnType<typeof db.user.findUnique>> = null;
  try {
    user = await db.user.findUnique({ where: { email } });
  } catch (err) {
    console.error("Login database error:", err);
    redirect("/super-admin?error=Database connection failed. Check DATABASE_URL and MongoDB Atlas network access.");
  }
  if (!user || !verify(pw, user.password)) redirect("/super-admin?error=Email or password is incorrect");
  await startSession(user.id);
  redirect(user.role === "SUPER_ADMIN" ? "/super-admin" : "/dashboard");
}

export async function logout() {
  await endSession();
  redirect("/super-admin");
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
const image = z.string().url().startsWith("https://");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);
const schema = z.object({
  title: text, category: text, shortDescription: text, description: text, location: text,
  startDate: date, endDate: date, startTime: time, endTime: time,
  registrationStart: text, registrationEnd: text, coverImage: image,
  organizerName: text, organizerEmail: z.string().email(), organizerInstagram: z.string().regex(/^@?[\w.]{1,30}$/),
  details: z.string().max(5000), faqs: z.string().max(5000), ctaLabel: z.string().max(40),
  mapUrl: z.union([z.literal(""), image]),
});

export async function saveEvent(f: FormData) {
  const user = await requireUser();
  const admin = user.role === "SUPER_ADMIN";
  const back = admin ? "/super-admin" : "/dashboard";
  const id = String(f.get("id") || "");
  const old = id ? await db.event.findUnique({ where: { id } }) : null;
  if (id && (!old || (!admin && (old.hostId !== user.id || ["COMPLETED", "CANCELLED"].includes(old.status))))) redirect("/dashboard?error=You cannot edit that event");
  let failed = false;
  try {
    const cover = await upload(f.get("coverFile"));
    if (cover) f.set("coverImage", cover);
    const extra = await Promise.all(f.getAll("galleryFiles").map(upload));
    f.set("gallery", [String(f.get("gallery") || ""), ...extra].join("\n"));
  } catch { failed = true; }
  if (failed) redirect(`${back}?error=Image upload failed. Check the file type and Cloudinary settings`);
  const raw: Record<string, FormDataEntryValue> = {};
  f.forEach((v, k) => { raw[k] = v; });
  const r = schema.safeParse(raw);
  if (!r.success) redirect(`${back}?error=Check this field: ${r.error.issues[0].path[0] as string}${id ? "&edit=" + id : ""}`);
  const off = appUtcOffset();
  const registrationStart = new Date(r.data.registrationStart + off), registrationEnd = new Date(r.data.registrationEnd + off);
  const gallery = String(f.get("gallery") || "").split(/\s+/).filter((u) => image.safeParse(u).success);
  if (r.data.endDate < r.data.startDate || !(registrationEnd > registrationStart)) redirect(`${back}?error=End dates must be after start dates${id ? "&edit=" + id : ""}`);
  const status = admin ? "APPROVED" : f.get("intent") === "draft" ? "DRAFT" : "PENDING";
  const data = { ...r.data, organizerInstagram: r.data.organizerInstagram.replace("@", ""), registrationStart, registrationEnd, gallery, status: status as "APPROVED" | "DRAFT" | "PENDING", rejectionReason: null };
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
