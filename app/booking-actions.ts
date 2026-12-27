"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { envVar } from "@/lib/env";
import { sendBookingNotification } from "@/lib/mail";
import { uploadPrivateProof } from "@/lib/upload";
import {
  checkRateLimit,
  computeBookingAvailability,
  expireOverdueSelections,
  generateRegistrationId,
  generateToken,
  hashToken,
  issueSelectionToken,
  logBookingAudit,
  normalizeEmail,
  normalizePhone,
} from "@/lib/bookings";

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  data?: any;
};

async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for") || h.get("x-real-ip") || "unknown";
  return fwd.split(",")[0].trim() || "unknown";
}

const waitlistSchema = z.object({
  slug: z.string().trim().min(1),
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z.string().trim().min(10, "Enter a valid phone number").max(25),
  instagram: z.string().trim().regex(/^@?[\w.]{1,30}$/, "Enter a valid Instagram username"),
  city: z.string().trim().min(2, "Enter your city").max(80),
  age: z.coerce.number().int().min(16, "Minimum age is 16").max(99, "Enter a valid age"),
  bikeModel: z.string().trim().min(2, "Enter your bike model").max(120),
  ridingExperience: z.string().trim().min(2, "Select or describe your riding experience").max(120),
});

export async function submitWaitlistRegistration(_prev: ActionState, f: FormData): Promise<ActionState> {
  const parsed = waitlistSchema.safeParse({
    slug: f.get("slug"),
    fullName: f.get("fullName"),
    email: f.get("email"),
    phone: f.get("phone"),
    instagram: f.get("instagram"),
    city: f.get("city"),
    age: f.get("age"),
    bikeModel: f.get("bikeModel"),
    ridingExperience: f.get("ridingExperience"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || "Please check all fields." };
  }

  const d = parsed.data;
  const normEmail = normalizeEmail(d.email);
  const normPhone = normalizePhone(d.phone);
  if (normPhone.length < 10 || normPhone.length > 15) {
    return { ok: false, error: "Enter a valid 10 to 15 digit phone number." };
  }

  const ip = await clientIp();
  const allowedIp = await checkRateLimit(`waitlist:ip:${ip}`, 20, 600);
  if (!allowedIp) {
    return { ok: false, error: "Too many registration attempts. Please try again in a few minutes." };
  }

  const event = await db.event.findFirst({
    where: { slug: d.slug, status: "APPROVED" },
  });
  if (!event) return { ok: false, error: "This experience is not accepting registrations." };

  await expireOverdueSelections(event.id);
  const confirmedCount = await db.eventRegistration.count({
    where: { eventId: event.id, status: "CONFIRMED" },
  });
  const availability = computeBookingAvailability(event, confirmedCount);
  if (!availability.canRegister) {
    return { ok: false, error: `Registration unavailable: ${availability.label}` };
  }

  const existing = await db.eventRegistration.findFirst({
    where: {
      eventId: event.id,
      OR: [{ normalizedEmail: normEmail }, { normalizedPhone: normPhone }],
    },
  });
  if (existing) {
    return {
      ok: false,
      error: `You are already registered for this experience (ID: ${existing.registrationId}). Use Check Registration Status to view your status.`,
    };
  }

  const registrationId = await generateRegistrationId();
  const statusToken = generateToken();
  const statusLookupTokenHash = hashToken(statusToken);

  let created: { id: string; registrationId: string; fullName: string; email: string } | null = null;
  try {
    created = await db.eventRegistration.create({
      data: {
        registrationId,
        eventId: event.id,
        fullName: d.fullName,
        email: d.email.trim(),
        normalizedEmail: normEmail,
        phone: d.phone.trim(),
        normalizedPhone: normPhone,
        instagram: d.instagram.replace(/^@/, ""),
        city: d.city,
        age: d.age,
        bikeModel: d.bikeModel,
        ridingExperience: d.ridingExperience,
        status: "WAITLISTED",
        paymentStatus: "PENDING",
        statusLookupTokenHash,
      },
      select: { id: true, registrationId: true, fullName: true, email: true },
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return { ok: false, error: "You have already registered for this experience with this email or phone number." };
    }
    console.error("Waitlist registration failed:", err);
    return { ok: false, error: "Could not submit your registration right now. Please try again." };
  }

  await logBookingAudit({
    eventId: event.id,
    registrationId: created.id,
    actorEmail: created.email,
    action: "WAITLIST_REGISTERED",
    details: `Registered with ID ${created.registrationId}`,
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  await sendBookingNotification({
    type: "WAITLIST_CONFIRMED",
    actionKey: `waitlist:${created.id}`,
    eventId: event.id,
    eventTitle: event.title,
    eventSlug: event.slug,
    registrationDbId: created.id,
    registrationCode: created.registrationId,
    recipientEmail: created.email,
    recipientName: created.fullName,
    statusUrl: `${siteUrl}/events/${event.slug}/status/${statusToken}`,
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath("/super-admin/bookings");
  revalidatePath("/dashboard/bookings");
  redirect(`/events/${event.slug}/status/${statusToken}?registered=1`);
}

export async function lookupRegistrationStatus(_prev: ActionState, f: FormData): Promise<ActionState> {
  const regCode = String(f.get("registrationId") || "").trim().toUpperCase();
  const email = normalizeEmail(String(f.get("email") || ""));
  if (!regCode || !email) {
    return { ok: false, error: "Enter both your Registration ID and registered Email." };
  }

  const ip = await clientIp();
  const okRate = await checkRateLimit(`lookup:ip:${ip}`, 25, 600);
  if (!okRate) {
    return { ok: false, error: "Too many status checks. Please wait a few minutes." };
  }

  const reg = await db.eventRegistration.findFirst({
    where: { registrationId: regCode, normalizedEmail: email },
    include: {
      event: { select: { id: true, title: true, slug: true, startDate: true, location: true, feeAmount: true } },
    },
  });
  if (!reg) {
    return { ok: false, error: "No registration matches that Registration ID and email address." };
  }

  await expireOverdueSelections(reg.eventId);
  const fresh = await db.eventRegistration.findUnique({
    where: { id: reg.id },
    include: {
      event: { select: { id: true, title: true, slug: true, startDate: true, location: true, feeAmount: true } },
    },
  });
  if (!fresh) return { ok: false, error: "Registration not found." };

  const intent = String(f.get("intent") || "");
  if (intent === "resend-link" && ["SELECTED", "FORM_SUBMITTED"].includes(fresh.status) && fresh.confirmationDeadline && fresh.confirmationDeadline.getTime() > Date.now()) {
    const canResend = await checkRateLimit(`self-link:${fresh.id}`, 3, 900);
    if (!canResend) {
      return { ok: false, error: "Please wait before requesting another link email." };
    }
    const rawToken = await issueSelectionToken({
      registrationId: fresh.id,
      eventId: fresh.eventId,
      batchId: fresh.selectionBatchId,
      expiresAt: fresh.confirmationDeadline,
    });
    const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
    await sendBookingNotification({
      type: "SELECTED",
      actionKey: `self-link:${fresh.id}:${Date.now()}`,
      eventId: fresh.event.id,
      eventTitle: fresh.event.title,
      eventSlug: fresh.event.slug,
      registrationDbId: fresh.id,
      registrationCode: fresh.registrationId,
      recipientEmail: fresh.email,
      recipientName: fresh.fullName,
      confirmUrl: `${siteUrl}/events/${fresh.event.slug}/confirm/${rawToken}`,
      deadline: fresh.confirmationDeadline,
      amount: fresh.event.feeAmount,
    });
    return {
      ok: true,
      message: "If your selection is active, a fresh confirmation link has been emailed to you.",
      data: {
        registrationId: fresh.registrationId,
        fullName: fresh.fullName,
        status: fresh.status,
        paymentStatus: fresh.paymentStatus,
        confirmationDeadline: fresh.confirmationDeadline?.toISOString() || null,
        seatNumber: fresh.seatNumber,
        eventTitle: fresh.event.title,
        eventSlug: fresh.event.slug,
      },
    };
  }

  return {
    ok: true,
    data: {
      registrationId: fresh.registrationId,
      fullName: fresh.fullName,
      status: fresh.status,
      paymentStatus: fresh.paymentStatus,
      confirmationDeadline: fresh.confirmationDeadline?.toISOString() || null,
      seatNumber: fresh.seatNumber,
      eventTitle: fresh.event.title,
      eventSlug: fresh.event.slug,
    },
  };
}

const confirmFormSchema = z.object({
  slug: z.string().trim().min(1),
  token: z.string().trim().min(16),
  legalName: z.string().trim().min(2, "Enter your full legal name").max(120),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z.string().trim().min(10, "Enter a valid phone number").max(25),
  age: z.coerce.number().int().min(16, "Minimum age is 16").max(99, "Enter a valid age"),
  city: z.string().trim().min(2, "Enter your city").max(80),
  bikeModel: z.string().trim().min(2, "Enter your bike model").max(120),
  bikeRegistrationNumber: z.string().trim().min(3, "Enter your bike registration number").max(30),
  drivingLicenceNumber: z.string().trim().max(40).default(""),
  emergencyContactName: z.string().trim().min(2, "Enter emergency contact name").max(120),
  emergencyContactPhone: z.string().trim().min(10, "Enter emergency contact phone").max(25),
  medicalInfo: z.string().trim().max(1000).default(""),
  additionalDetails: z.string().trim().max(1000).default(""),
});

async function resolveActiveToken(slug: string, rawToken: string) {
  const tokenRecord = await db.selectionToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      registration: {
        include: {
          event: true,
        },
      },
    },
  });
  if (!tokenRecord || tokenRecord.revokedAt) return null;
  if (tokenRecord.registration.event.slug !== slug) return null;
  await expireOverdueSelections(tokenRecord.eventId);
  const freshReg = await db.eventRegistration.findUnique({
    where: { id: tokenRecord.registrationId },
    include: { event: true },
  });
  if (!freshReg) return null;
  return { tokenRecord, reg: freshReg, event: freshReg.event };
}

export async function submitConfirmationDetails(_prev: ActionState, f: FormData): Promise<ActionState> {
  const parsed = confirmFormSchema.safeParse({
    slug: f.get("slug"),
    token: f.get("token"),
    legalName: f.get("legalName"),
    email: f.get("email"),
    phone: f.get("phone"),
    age: f.get("age"),
    city: f.get("city"),
    bikeModel: f.get("bikeModel"),
    bikeRegistrationNumber: f.get("bikeRegistrationNumber"),
    drivingLicenceNumber: f.get("drivingLicenceNumber") ?? "",
    emergencyContactName: f.get("emergencyContactName"),
    emergencyContactPhone: f.get("emergencyContactPhone"),
    medicalInfo: f.get("medicalInfo") ?? "",
    additionalDetails: f.get("additionalDetails") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || "Check all required fields." };
  }

  const d = parsed.data;
  const normEmail = normalizeEmail(d.email);
  const normPhone = normalizePhone(d.phone);
  const normEmergencyPhone = normalizePhone(d.emergencyContactPhone);
  if (normPhone.length < 10 || normPhone.length > 15) {
    return { ok: false, error: "Enter a valid phone number." };
  }
  if (normEmergencyPhone.length < 10 || normEmergencyPhone.length > 15) {
    return { ok: false, error: "Enter a valid emergency contact phone number." };
  }

  const resolved = await resolveActiveToken(d.slug, d.token);
  if (!resolved) {
    return { ok: false, error: "Invalid or revoked confirmation link." };
  }
  const { reg, event } = resolved;

  if (reg.status === "EXPIRED" || (reg.confirmationDeadline && reg.confirmationDeadline.getTime() < Date.now() && !["PAYMENT_REVIEW", "CONFIRMED"].includes(reg.status))) {
    return { ok: false, error: "Your confirmation deadline has expired." };
  }
  if (!["SELECTED", "FORM_SUBMITTED"].includes(reg.status)) {
    return { ok: false, error: "Confirmation details cannot be modified in the current registration stage." };
  }

  const conflict = await db.eventRegistration.findFirst({
    where: {
      eventId: event.id,
      id: { not: reg.id },
      OR: [{ normalizedEmail: normEmail }, { normalizedPhone: normPhone }],
    },
  });
  if (conflict) {
    return { ok: false, error: "That email or phone number is already registered on another entry for this event." };
  }

  const now = new Date();
  await db.eventRegistration.update({
    where: { id: reg.id },
    data: {
      legalName: d.legalName,
      email: d.email.trim(),
      normalizedEmail: normEmail,
      phone: d.phone.trim(),
      normalizedPhone: normPhone,
      age: d.age,
      city: d.city,
      bikeModel: d.bikeModel,
      bikeRegistrationNumber: d.bikeRegistrationNumber.toUpperCase(),
      drivingLicenceNumber: d.drivingLicenceNumber.trim(),
      emergencyContactName: d.emergencyContactName,
      emergencyContactPhone: d.emergencyContactPhone.trim(),
      medicalInfo: d.medicalInfo,
      additionalDetails: d.additionalDetails,
      status: "FORM_SUBMITTED",
      formSubmittedAt: reg.formSubmittedAt ?? now,
    },
  });

  await logBookingAudit({
    eventId: event.id,
    registrationId: reg.id,
    actorEmail: d.email.trim(),
    action: "CONFIRMATION_FORM_SUBMITTED",
    details: `Submitted legal details and bike info for ${reg.registrationId}`,
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  await sendBookingNotification({
    type: "FORM_SUBMITTED",
    actionKey: `form:${reg.id}`,
    eventId: event.id,
    eventTitle: event.title,
    eventSlug: event.slug,
    registrationDbId: reg.id,
    registrationCode: reg.registrationId,
    recipientEmail: d.email.trim(),
    recipientName: d.legalName,
    confirmUrl: `${siteUrl}/events/${event.slug}/confirm/${d.token}`,
    deadline: reg.confirmationDeadline,
    amount: event.feeAmount,
  });

  revalidatePath(`/events/${event.slug}/confirm/${d.token}`);
  revalidatePath("/super-admin/bookings");
  revalidatePath("/dashboard/bookings");
  return { ok: true, message: "Details saved. Please proceed with payment and upload your screenshot below." };
}

export async function submitPaymentProof(_prev: ActionState, f: FormData): Promise<ActionState> {
  const slug = String(f.get("slug") || "").trim();
  const rawToken = String(f.get("token") || "").trim();
  const transactionReference = String(f.get("transactionReference") || "").trim().slice(0, 80);

  if (!slug || !rawToken) return { ok: false, error: "Invalid confirmation session." };

  const ip = await clientIp();
  const okRate = await checkRateLimit(`proof:ip:${ip}`, 15, 600);
  if (!okRate) return { ok: false, error: "Too many upload attempts. Please wait a few minutes." };

  const resolved = await resolveActiveToken(slug, rawToken);
  if (!resolved) return { ok: false, error: "Invalid or revoked confirmation link." };
  const { reg, event } = resolved;

  if (reg.status === "EXPIRED" || (reg.confirmationDeadline && reg.confirmationDeadline.getTime() < Date.now())) {
    return { ok: false, error: "Your confirmation deadline has expired." };
  }
  if (reg.status === "SELECTED") {
    return { ok: false, error: "Please complete and submit your participant confirmation form first." };
  }
  if (reg.status === "CONFIRMED") {
    return { ok: false, error: "Your participation is already confirmed." };
  }
  if (reg.status === "PAYMENT_REVIEW" || reg.paymentStatus === "PENDING_VERIFICATION") {
    return { ok: false, error: "Your payment proof is already awaiting organizer verification." };
  }
  if (reg.status !== "FORM_SUBMITTED" || !["PENDING", "REJECTED"].includes(reg.paymentStatus)) {
    return { ok: false, error: "Payment submission is not allowed in the current state." };
  }

  let screenshotImageId = "";
  try {
    screenshotImageId = await uploadPrivateProof(f.get("screenshot"), 5 * 1024 * 1024);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Invalid screenshot upload." };
  }

  const now = new Date();
  const updated = await db.eventRegistration.updateMany({
    where: {
      id: reg.id,
      status: "FORM_SUBMITTED",
      paymentStatus: { in: ["PENDING", "REJECTED"] },
    },
    data: {
      status: "PAYMENT_REVIEW",
      paymentStatus: "PENDING_VERIFICATION",
    },
  });

  if (updated.count !== 1) {
    await db.uploadedImage.delete({ where: { id: screenshotImageId } }).catch(() => {});
    return { ok: false, error: "Payment proof was already submitted or status changed. Refresh the page." };
  }

  const submission = await db.paymentSubmission.create({
    data: {
      registrationId: reg.id,
      eventId: event.id,
      amount: event.feeAmount,
      transactionReference,
      screenshotImageId,
      status: "PENDING_VERIFICATION",
      submittedAt: now,
    },
  });

  await logBookingAudit({
    eventId: event.id,
    registrationId: reg.id,
    actorEmail: reg.email,
    action: "PAYMENT_PROOF_SUBMITTED",
    details: `Submission ${submission.id} (ref: ${transactionReference || "none"}, amount: ${event.feeAmount})`,
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  await sendBookingNotification({
    type: "PAYMENT_SUBMITTED",
    actionKey: `proof:${submission.id}`,
    eventId: event.id,
    eventTitle: event.title,
    eventSlug: event.slug,
    registrationDbId: reg.id,
    registrationCode: reg.registrationId,
    recipientEmail: reg.email,
    recipientName: reg.legalName || reg.fullName,
    confirmUrl: `${siteUrl}/events/${event.slug}/confirm/${rawToken}`,
    amount: event.feeAmount,
  });

  revalidatePath(`/events/${event.slug}/confirm/${rawToken}`);
  revalidatePath("/super-admin/bookings");
  revalidatePath("/dashboard/bookings");
  return {
    ok: true,
    message: "Your payment proof has been submitted successfully. The organizer will verify your payment and confirm your participation.",
  };
}
