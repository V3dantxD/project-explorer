import { createHash, createHmac, randomBytes, randomInt } from "crypto";
import { db } from "./db";
import { envVar } from "./env";
import { today } from "./events";
import { sendBookingNotification } from "./mail";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  const secret = envVar("AUTH_SECRET");
  if (secret) return createHmac("sha256", secret).update(token).digest("hex");
  return createHash("sha256").update(token).digest("hex");
}

export async function generateRegistrationId(): Promise<string> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 6; i++) {
    const code = `PX-${year}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const existing = await db.eventRegistration.findUnique({ where: { registrationId: code } }).catch(() => null);
    if (!existing) return code;
  }
  return `PX-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export async function checkRateLimit(key: string, maxRequests: number, windowSeconds: number): Promise<boolean> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  try {
    const existing = await db.rateLimitBucket.findUnique({ where: { key } });
    if (!existing || existing.resetAt.getTime() <= now.getTime()) {
      await db.rateLimitBucket.upsert({
        where: { key },
        update: { count: 1, resetAt },
        create: { key, count: 1, resetAt },
      });
      return true;
    }
    if (existing.count >= maxRequests) return false;
    await db.rateLimitBucket.update({
      where: { key },
      data: { count: { increment: 1 } },
    });
    return true;
  } catch (err) {
    console.error("Rate limit check error:", err);
    return true;
  }
}

export type PublicBookingAvailability = {
  code: "OPEN" | "REGISTRATION_NOT_OPEN" | "REGISTRATION_CLOSED" | "EVENT_FULL" | "BOOKING_DISABLED";
  label: string;
  canRegister: boolean;
  confirmedCount: number;
  availableSeats: number;
};

export function computeBookingAvailability(
  event: {
    status: string;
    endDate: string;
    registrationStart: Date;
    registrationEnd: Date;
    bookingEnabled: boolean;
    waitlistEnabled: boolean;
    bookingStatus: string;
    maxParticipants: number;
  },
  confirmedCount: number,
): PublicBookingAvailability {
  const max = Math.max(1, event.maxParticipants || 20);
  const availableSeats = Math.max(0, max - confirmedCount);
  const now = new Date();

  if (!event.bookingEnabled) {
    return { code: "BOOKING_DISABLED", label: "Booking Disabled", canRegister: false, confirmedCount, availableSeats };
  }
  if (confirmedCount >= max || event.bookingStatus === "FULL") {
    return { code: "EVENT_FULL", label: "Event Full", canRegister: false, confirmedCount, availableSeats: 0 };
  }
  if (event.status !== "APPROVED" || event.endDate < today() || now > event.registrationEnd || event.bookingStatus === "CLOSED" || !event.waitlistEnabled) {
    return { code: "REGISTRATION_CLOSED", label: "Registration Closed", canRegister: false, confirmedCount, availableSeats };
  }
  if (now < event.registrationStart) {
    return { code: "REGISTRATION_NOT_OPEN", label: "Registration Not Open", canRegister: false, confirmedCount, availableSeats };
  }
  return { code: "OPEN", label: "Registration Open", canRegister: true, confirmedCount, availableSeats };
}

export async function logBookingAudit({
  eventId,
  registrationId,
  actorId,
  actorEmail,
  action,
  details = "",
}: {
  eventId: string;
  registrationId?: string | null;
  actorId?: string | null;
  actorEmail: string;
  action: string;
  details?: string;
}) {
  await db.bookingAuditLog
    .create({
      data: {
        eventId,
        registrationId: registrationId || null,
        actorId: actorId || null,
        actorEmail,
        action,
        details: details.slice(0, 1000),
      },
    })
    .catch((err) => console.error("Failed to write booking audit log:", err));
}

export async function expireOverdueSelections(eventId?: string): Promise<number> {
  const now = new Date();
  const overdue = await db.eventRegistration.findMany({
    where: {
      ...(eventId ? { eventId } : {}),
      status: { in: ["SELECTED", "FORM_SUBMITTED"] },
      paymentStatus: { in: ["PENDING", "REJECTED"] },
      confirmationDeadline: { lt: now },
    },
    include: {
      event: { select: { id: true, title: true, slug: true } },
    },
  });

  if (!overdue.length) return 0;

  let expiredCount = 0;
  for (const reg of overdue) {
    const res = await db.eventRegistration.updateMany({
      where: {
        id: reg.id,
        status: { in: ["SELECTED", "FORM_SUBMITTED"] },
        paymentStatus: { in: ["PENDING", "REJECTED"] },
        confirmationDeadline: { lt: now },
      },
      data: {
        status: "EXPIRED",
        expiredAt: now,
      },
    });
    if (res.count === 1) {
      expiredCount++;
      await db.selectionToken
        .updateMany({
          where: { registrationId: reg.id, revokedAt: null },
          data: { revokedAt: now },
        })
        .catch(() => {});
      await logBookingAudit({
        eventId: reg.eventId,
        registrationId: reg.id,
        actorEmail: "system",
        action: "SELECTION_EXPIRED",
        details: `Registration ${reg.registrationId} expired after confirmation deadline`,
      });
      await sendBookingNotification({
        type: "SELECTION_EXPIRED",
        actionKey: `expired:${reg.id}:${reg.confirmationDeadline?.toISOString() || ""}`,
        eventId: reg.event.id,
        eventTitle: reg.event.title,
        eventSlug: reg.event.slug,
        registrationDbId: reg.id,
        registrationCode: reg.registrationId,
        recipientEmail: reg.email,
        recipientName: reg.fullName,
      });
    }
  }
  return expiredCount;
}

export async function sendDeadlineReminders(): Promise<number> {
  const now = new Date();
  const soon = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const candidates = await db.eventRegistration.findMany({
    where: {
      status: { in: ["SELECTED", "FORM_SUBMITTED"] },
      paymentStatus: { in: ["PENDING", "REJECTED"] },
      confirmationDeadline: { gt: now, lte: soon },
    },
    include: {
      event: { select: { id: true, title: true, slug: true, feeAmount: true } },
    },
  });

  let sent = 0;
  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  for (const reg of candidates) {
    const actionKey = `reminder:${reg.id}:${reg.confirmationDeadline?.toISOString() || ""}`;
    const already = await db.notificationLog
      .findFirst({ where: { registrationId: reg.id, type: "DEADLINE_REMINDER", actionKey } })
      .catch(() => null);
    if (already) continue;

    // Issue a fresh link token or reuse? Issuing a fresh active token would invalidate old link; instead send link to status page or issue fresh token only when admin triggers, OR store confirm token? Wait: tokens are hashed so we can't reconstruct raw token — generating a fresh token and revoking previous or directing to status page! Wait: let's issue a fresh token in cron reminder only when we notify, or send status page link! Better: generate a fresh token and keep same deadline so the reminder email has a direct working 1-click link!
    const rawToken = generateToken();
    await db.selectionToken.updateMany({ where: { registrationId: reg.id, revokedAt: null }, data: { revokedAt: now } });
    await db.selectionToken.create({
      data: {
        tokenHash: hashToken(rawToken),
        registrationId: reg.id,
        eventId: reg.eventId,
        batchId: reg.selectionBatchId,
        expiresAt: reg.confirmationDeadline!,
      },
    });
    const res = await sendBookingNotification({
      type: "DEADLINE_REMINDER",
      actionKey,
      eventId: reg.event.id,
      eventTitle: reg.event.title,
      eventSlug: reg.event.slug,
      registrationDbId: reg.id,
      registrationCode: reg.registrationId,
      recipientEmail: reg.email,
      recipientName: reg.fullName,
      confirmUrl: `${siteUrl}/events/${reg.event.slug}/confirm/${rawToken}`,
      deadline: reg.confirmationDeadline,
      amount: reg.event.feeAmount,
    });
    if (res.ok) sent++;
  }
  return sent;
}

export async function issueSelectionToken({
  registrationId,
  eventId,
  batchId,
  expiresAt,
}: {
  registrationId: string;
  eventId: string;
  batchId?: string | null;
  expiresAt: Date;
}): Promise<string> {
  const now = new Date();
  await db.selectionToken.updateMany({
    where: { registrationId, revokedAt: null },
    data: { revokedAt: now },
  });
  const rawToken = generateToken();
  await db.selectionToken.create({
    data: {
      tokenHash: hashToken(rawToken),
      registrationId,
      eventId,
      batchId: batchId || null,
      expiresAt,
    },
  });
  return rawToken;
}

export function cryptoShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function getEventBookingMetrics(eventId: string) {
  await expireOverdueSelections(eventId);
  const [event, regs, submissions] = await Promise.all([
    db.event.findUnique({ where: { id: eventId } }),
    db.eventRegistration.findMany({ where: { eventId } }),
    db.paymentSubmission.findMany({ where: { eventId } }),
  ]);
  if (!event) return null;

  const totalWaitlist = regs.filter((r) => r.status === "WAITLISTED").length;
  const awaitingConfirmation = regs.filter((r) => r.status === "SELECTED" || r.status === "FORM_SUBMITTED").length;
  const confirmedParticipants = regs.filter((r) => r.status === "CONFIRMED").length;
  const paymentVerificationPending = regs.filter((r) => r.status === "PAYMENT_REVIEW").length;
  const totalSelected = regs.filter((r) => ["SELECTED", "FORM_SUBMITTED", "PAYMENT_REVIEW", "CONFIRMED"].includes(r.status)).length;
  const paymentPending = regs.filter((r) => ["SELECTED", "FORM_SUBMITTED"].includes(r.status) && r.paymentStatus === "PENDING").length;
  const paymentApproved = submissions.filter((s) => s.status === "APPROVED").length;
  const paymentRejected = submissions.filter((s) => s.status === "REJECTED").length;
  const expiredSelections = regs.filter((r) => r.status === "EXPIRED").length;
  const activeHolds = awaitingConfirmation + paymentVerificationPending;
  const availableSeats = Math.max(0, event.maxParticipants - confirmedParticipants);
  const openForSelection = Math.max(0, event.maxParticipants - confirmedParticipants - activeHolds);

  return {
    event,
    metrics: {
      totalWaitlist,
      totalSelected,
      awaitingConfirmation,
      confirmedParticipants,
      paymentPending,
      paymentVerificationPending,
      paymentApproved,
      paymentRejected,
      availableSeats,
      openForSelection,
      expiredSelections,
      maxParticipants: event.maxParticipants,
    },
  };
}
