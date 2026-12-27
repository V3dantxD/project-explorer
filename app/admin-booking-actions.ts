"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { envVar } from "@/lib/env";
import { sendBookingNotification } from "@/lib/mail";
import {
  cryptoShuffle,
  expireOverdueSelections,
  issueSelectionToken,
  logBookingAudit,
} from "@/lib/bookings";
import type { ActionState } from "@/app/booking-actions";

function revalidateBookingViews(slug?: string) {
  revalidatePath("/super-admin/bookings");
  revalidatePath("/dashboard/bookings");
  revalidatePath("/super-admin");
  revalidatePath("/dashboard");
  if (slug) revalidatePath(`/events/${slug}`);
}

export async function runSelectionAction(_prev: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser();
  const eventId = String(f.get("eventId") || "").trim();
  const selectionType = String(f.get("selectionType") || "RANDOM").toUpperCase();
  const requestedCount = Number(f.get("count") || 0);
  const manualRegDbId = String(f.get("registrationDbId") || "").trim();

  if (!/^[a-f\d]{24}$/i.test(eventId)) {
    return { ok: false, error: "Invalid event selected." };
  }
  if (!["RANDOM", "MANUAL", "REPLACEMENT"].includes(selectionType)) {
    return { ok: false, error: "Invalid selection type." };
  }

  const event = await db.event.findUnique({ where: { id: eventId } });
  if (!event) return { ok: false, error: "Event not found." };

  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const isAuthorizedHost = user.role === "EVENT_HOST" && event.hostId === user.id && event.hostCanSelect;
  if (!isSuperAdmin && !isAuthorizedHost) {
    return { ok: false, error: "You are not authorized to run participant selection for this event." };
  }

  await expireOverdueSelections(event.id);
  const freshEvent = await db.event.findUnique({ where: { id: event.id } });
  if (!freshEvent) return { ok: false, error: "Event not found." };

  // Optimistic concurrency lock on event.selectionVersion to prevent overlapping selection rounds
  const lock = await db.event.updateMany({
    where: { id: freshEvent.id, selectionVersion: freshEvent.selectionVersion },
    data: { selectionVersion: { increment: 1 } },
  });
  if (lock.count !== 1) {
    return { ok: false, error: "Another booking operation ran simultaneously. Please refresh and try again." };
  }

  const [confirmedCount, activeHolds] = await Promise.all([
    db.eventRegistration.count({ where: { eventId: freshEvent.id, status: "CONFIRMED" } }),
    db.eventRegistration.count({
      where: { eventId: freshEvent.id, status: { in: ["SELECTED", "FORM_SUBMITTED", "PAYMENT_REVIEW"] } },
    }),
  ]);
  const openForSelection = Math.max(0, freshEvent.maxParticipants - confirmedCount - activeHolds);

  if (openForSelection <= 0) {
    return {
      ok: false,
      error: "No open seats available for selection (all capacity is currently confirmed or awaiting confirmation).",
    };
  }

  let chosenIds: string[] = [];
  if (selectionType === "MANUAL") {
    if (!/^[a-f\d]{24}$/i.test(manualRegDbId)) {
      return { ok: false, error: "Invalid participant selected." };
    }
    const target = await db.eventRegistration.findFirst({
      where: { id: manualRegDbId, eventId: freshEvent.id, status: "WAITLISTED" },
    });
    if (!target) {
      return { ok: false, error: "Participant is no longer in the eligible waitlisted pool." };
    }
    chosenIds = [target.id];
  } else {
    const count = Math.floor(requestedCount);
    if (!Number.isFinite(count) || count < 1) {
      return { ok: false, error: "Enter at least 1 participant to select." };
    }
    if (count > openForSelection) {
      return {
        ok: false,
        error: `Only ${openForSelection} seat${openForSelection === 1 ? "" : "s"} available for selection right now.`,
      };
    }

    const waitlisted = await db.eventRegistration.findMany({
      where: { eventId: freshEvent.id, status: "WAITLISTED" },
      select: { id: true },
    });
    if (!waitlisted.length) {
      return { ok: false, error: "There are no eligible waitlisted participants left." };
    }
    chosenIds = cryptoShuffle(waitlisted.map((w) => w.id)).slice(0, Math.min(count, waitlisted.length));
  }

  const now = new Date();
  const deadlineHours = Math.max(1, freshEvent.confirmationDeadlineHours || 24);
  const confirmationDeadline = new Date(now.getTime() + deadlineHours * 60 * 60 * 1000);

  const batch = await db.selectionBatch.create({
    data: {
      eventId: freshEvent.id,
      selectionCount: selectionType === "MANUAL" ? 1 : Math.floor(requestedCount),
      selectedCount: 0,
      selectionType: selectionType as "RANDOM" | "MANUAL" | "REPLACEMENT",
      createdById: user.id,
      createdByEmail: user.email,
      note:
        selectionType === "REPLACEMENT"
          ? "Replacement selection for reopened seats"
          : selectionType === "MANUAL"
            ? "Manual organizer selection"
            : "Random waitlist draw",
    },
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  let selectedCount = 0;

  for (const regId of chosenIds) {
    const updated = await db.eventRegistration.updateMany({
      where: { id: regId, eventId: freshEvent.id, status: "WAITLISTED" },
      data: {
        status: "SELECTED",
        paymentStatus: "PENDING",
        selectionBatchId: batch.id,
        selectedAt: now,
        confirmationDeadline,
        expiredAt: null,
      },
    });
    if (updated.count !== 1) continue;

    selectedCount++;
    const reg = await db.eventRegistration.findUnique({ where: { id: regId } });
    if (!reg) continue;

    const rawToken = await issueSelectionToken({
      registrationId: reg.id,
      eventId: freshEvent.id,
      batchId: batch.id,
      expiresAt: confirmationDeadline,
    });

    await sendBookingNotification({
      type: selectionType === "REPLACEMENT" ? "REPLACEMENT_SELECTED" : "SELECTED",
      actionKey: `select:${batch.id}:${reg.id}`,
      eventId: freshEvent.id,
      eventTitle: freshEvent.title,
      eventSlug: freshEvent.slug,
      registrationDbId: reg.id,
      registrationCode: reg.registrationId,
      recipientEmail: reg.email,
      recipientName: reg.fullName,
      confirmUrl: `${siteUrl}/events/${freshEvent.slug}/confirm/${rawToken}`,
      deadline: confirmationDeadline,
      amount: freshEvent.feeAmount,
    });
  }

  await db.selectionBatch.update({
    where: { id: batch.id },
    data: { selectedCount },
  });

  await logBookingAudit({
    eventId: freshEvent.id,
    actorId: user.id,
    actorEmail: user.email,
    action: `SELECTION_${selectionType}`,
    details: `Batch ${batch.id}: selected ${selectedCount} participant(s)`,
  });

  revalidateBookingViews(freshEvent.slug);
  return {
    ok: true,
    message: `Selected ${selectedCount} participant${selectedCount === 1 ? "" : "s"} and sent confirmation emails.`,
  };
}

export async function approvePaymentAction(_prev: ActionState, f: FormData): Promise<ActionState> {
  const admin = await requireUser(true);
  const submissionId = String(f.get("submissionId") || "").trim();
  if (!/^[a-f\d]{24}$/i.test(submissionId)) {
    return { ok: false, error: "Invalid payment submission." };
  }

  const submission = await db.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: { registration: true, event: true },
  });
  if (!submission) return { ok: false, error: "Payment submission not found." };

  if (submission.status !== "PENDING_VERIFICATION") {
    return { ok: false, error: `This submission has already been ${submission.status.toLowerCase()}.` };
  }
  if (submission.registration.status === "EXPIRED") {
    return { ok: false, error: "Cannot approve payment because the participant's selection has expired." };
  }
  if (submission.registration.status === "CONFIRMED") {
    return { ok: false, error: "Participant is already confirmed." };
  }
  if (submission.registration.status !== "PAYMENT_REVIEW") {
    return { ok: false, error: "Registration is not awaiting payment review." };
  }

  const lock = await db.event.updateMany({
    where: { id: submission.eventId, selectionVersion: submission.event.selectionVersion },
    data: { selectionVersion: { increment: 1 } },
  });
  if (lock.count !== 1) {
    return { ok: false, error: "Concurrent booking update detected. Please refresh and try again." };
  }

  const confirmedRegs = await db.eventRegistration.findMany({
    where: { eventId: submission.eventId, status: "CONFIRMED" },
    select: { seatNumber: true },
  });
  if (confirmedRegs.length >= submission.event.maxParticipants) {
    return { ok: false, error: "Event capacity is already full. Cannot confirm another seat." };
  }

  const usedSeats = new Set(confirmedRegs.map((r) => r.seatNumber).filter((n): n is number => typeof n === "number"));
  let nextSeat = 1;
  while (usedSeats.has(nextSeat)) nextSeat++;

  const now = new Date();
  const subUpdate = await db.paymentSubmission.updateMany({
    where: { id: submission.id, status: "PENDING_VERIFICATION" },
    data: {
      status: "APPROVED",
      reviewedAt: now,
      reviewedById: admin.id,
      reviewedByEmail: admin.email,
      rejectionReason: null,
    },
  });
  if (subUpdate.count !== 1) {
    return { ok: false, error: "This payment was already processed concurrently." };
  }

  const regUpdate = await db.eventRegistration.updateMany({
    where: { id: submission.registrationId, status: "PAYMENT_REVIEW" },
    data: {
      status: "CONFIRMED",
      paymentStatus: "APPROVED",
      confirmedAt: now,
      seatNumber: nextSeat,
    },
  });
  if (regUpdate.count !== 1) {
    // Roll back submission status if registration transitioned unexpectedly
    await db.paymentSubmission.update({
      where: { id: submission.id },
      data: { status: "PENDING_VERIFICATION", reviewedAt: null, reviewedById: null, reviewedByEmail: null },
    });
    return { ok: false, error: "Registration state changed concurrently. Please refresh." };
  }

  await db.selectionToken.updateMany({
    where: { registrationId: submission.registrationId, revokedAt: null },
    data: { usedAt: now },
  });

  if (confirmedRegs.length + 1 >= submission.event.maxParticipants && submission.event.bookingStatus !== "FULL") {
    await db.event.update({
      where: { id: submission.eventId },
      data: { bookingStatus: "FULL" },
    });
  }

  await logBookingAudit({
    eventId: submission.eventId,
    registrationId: submission.registrationId,
    actorId: admin.id,
    actorEmail: admin.email,
    action: "PAYMENT_APPROVED",
    details: `Approved payment ${submission.id} and assigned seat #${nextSeat} to ${submission.registration.registrationId}`,
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  const latestToken = await db.selectionToken.findFirst({
    where: { registrationId: submission.registrationId, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const confirmUrl = latestToken ? undefined : `${siteUrl}/events/${submission.event.slug}`;

  await sendBookingNotification({
    type: "PAYMENT_APPROVED",
    actionKey: `pay-approved:${submission.id}`,
    eventId: submission.event.id,
    eventTitle: submission.event.title,
    eventSlug: submission.event.slug,
    registrationDbId: submission.registrationId,
    registrationCode: submission.registration.registrationId,
    recipientEmail: submission.registration.email,
    recipientName: submission.registration.legalName || submission.registration.fullName,
    amount: submission.amount,
    seatNumber: nextSeat,
    confirmUrl,
  });

  await sendBookingNotification({
    type: "RIDE_CONFIRMED",
    actionKey: `ride-confirmed:${submission.registrationId}`,
    eventId: submission.event.id,
    eventTitle: submission.event.title,
    eventSlug: submission.event.slug,
    eventDate: `${submission.event.startDate} to ${submission.event.endDate}`,
    eventTime: `${submission.event.startTime} – ${submission.event.endTime}`,
    eventLocation: submission.event.location,
    registrationDbId: submission.registrationId,
    registrationCode: submission.registration.registrationId,
    recipientEmail: submission.registration.email,
    recipientName: submission.registration.legalName || submission.registration.fullName,
    seatNumber: nextSeat,
    confirmUrl,
  });

  revalidateBookingViews(submission.event.slug);
  return {
    ok: true,
    message: `Payment approved for ${submission.registration.registrationId} (Seat #${nextSeat} assigned).`,
  };
}

export async function rejectPaymentAction(_prev: ActionState, f: FormData): Promise<ActionState> {
  const admin = await requireUser(true);
  const submissionId = String(f.get("submissionId") || "").trim();
  const reason = String(f.get("reason") || "").trim().slice(0, 500);

  if (!/^[a-f\d]{24}$/i.test(submissionId)) {
    return { ok: false, error: "Invalid payment submission." };
  }
  if (reason.length < 3) {
    return { ok: false, error: "Please provide a clear rejection reason (at least 3 characters)." };
  }

  const submission = await db.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: { registration: true, event: true },
  });
  if (!submission) return { ok: false, error: "Payment submission not found." };

  if (submission.status !== "PENDING_VERIFICATION") {
    return { ok: false, error: `This submission has already been ${submission.status.toLowerCase()}.` };
  }

  const now = new Date();
  const subUpdate = await db.paymentSubmission.updateMany({
    where: { id: submission.id, status: "PENDING_VERIFICATION" },
    data: {
      status: "REJECTED",
      rejectionReason: reason,
      reviewedAt: now,
      reviewedById: admin.id,
      reviewedByEmail: admin.email,
    },
  });
  if (subUpdate.count !== 1) {
    return { ok: false, error: "This payment was already reviewed concurrently." };
  }

  await db.eventRegistration.updateMany({
    where: { id: submission.registrationId, status: "PAYMENT_REVIEW" },
    data: {
      status: "FORM_SUBMITTED",
      paymentStatus: "REJECTED",
    },
  });

  await logBookingAudit({
    eventId: submission.eventId,
    registrationId: submission.registrationId,
    actorId: admin.id,
    actorEmail: admin.email,
    action: "PAYMENT_REJECTED",
    details: `Rejected payment ${submission.id}: ${reason}`,
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  const deadline = submission.registration.confirmationDeadline ?? new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const rawToken = await issueSelectionToken({
    registrationId: submission.registrationId,
    eventId: submission.eventId,
    batchId: submission.registration.selectionBatchId,
    expiresAt: deadline,
  });

  await sendBookingNotification({
    type: "PAYMENT_REJECTED",
    actionKey: `pay-rejected:${submission.id}`,
    eventId: submission.event.id,
    eventTitle: submission.event.title,
    eventSlug: submission.event.slug,
    registrationDbId: submission.registrationId,
    registrationCode: submission.registration.registrationId,
    recipientEmail: submission.registration.email,
    recipientName: submission.registration.legalName || submission.registration.fullName,
    rejectionReason: reason,
    deadline,
    confirmUrl: `${siteUrl}/events/${submission.event.slug}/confirm/${rawToken}`,
  });

  revalidateBookingViews(submission.event.slug);
  return {
    ok: true,
    message: `Payment rejected for ${submission.registration.registrationId}. Participant notified.`,
  };
}

export async function reinstateRegistrationAction(_prev: ActionState, f: FormData): Promise<ActionState> {
  const admin = await requireUser(true);
  const registrationDbId = String(f.get("registrationDbId") || "").trim();
  if (!/^[a-f\d]{24}$/i.test(registrationDbId)) {
    return { ok: false, error: "Invalid registration." };
  }

  const reg = await db.eventRegistration.findUnique({
    where: { id: registrationDbId },
    include: { event: true },
  });
  if (!reg) return { ok: false, error: "Registration not found." };
  if (!["EXPIRED", "REJECTED"].includes(reg.status)) {
    return { ok: false, error: "Only expired or rejected registrations can be reinstated." };
  }

  const [confirmedCount, activeHolds] = await Promise.all([
    db.eventRegistration.count({ where: { eventId: reg.eventId, status: "CONFIRMED" } }),
    db.eventRegistration.count({
      where: { eventId: reg.eventId, status: { in: ["SELECTED", "FORM_SUBMITTED", "PAYMENT_REVIEW"] } },
    }),
  ]);
  if (confirmedCount + activeHolds >= reg.event.maxParticipants) {
    return { ok: false, error: "No open seats available to reinstate this participant." };
  }

  const now = new Date();
  const newDeadline = new Date(now.getTime() + Math.max(1, reg.event.confirmationDeadlineHours || 24) * 60 * 60 * 1000);
  await db.eventRegistration.update({
    where: { id: reg.id },
    data: {
      status: "SELECTED",
      paymentStatus: "PENDING",
      selectedAt: now,
      confirmationDeadline: newDeadline,
      expiredAt: null,
      reinstatedCount: { increment: 1 },
    },
  });

  const rawToken = await issueSelectionToken({
    registrationId: reg.id,
    eventId: reg.eventId,
    batchId: reg.selectionBatchId,
    expiresAt: newDeadline,
  });

  await logBookingAudit({
    eventId: reg.eventId,
    registrationId: reg.id,
    actorId: admin.id,
    actorEmail: admin.email,
    action: "REGISTRATION_REINSTATED",
    details: `Reinstated ${reg.registrationId} to SELECTED with new deadline`,
  });

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  await sendBookingNotification({
    type: "SELECTED",
    actionKey: `reinstate:${reg.id}:${Date.now()}`,
    eventId: reg.event.id,
    eventTitle: reg.event.title,
    eventSlug: reg.event.slug,
    registrationDbId: reg.id,
    registrationCode: reg.registrationId,
    recipientEmail: reg.email,
    recipientName: reg.fullName,
    confirmUrl: `${siteUrl}/events/${reg.event.slug}/confirm/${rawToken}`,
    deadline: newDeadline,
    amount: reg.event.feeAmount,
  });

  revalidateBookingViews(reg.event.slug);
  return { ok: true, message: `Reinstated ${reg.registrationId} and sent a fresh confirmation email.` };
}

export async function resendParticipantNotificationAction(_prev: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser();
  const registrationDbId = String(f.get("registrationDbId") || "").trim();
  const notifType = String(f.get("notifType") || "").trim();

  if (!/^[a-f\d]{24}$/i.test(registrationDbId)) {
    return { ok: false, error: "Invalid registration." };
  }

  const reg = await db.eventRegistration.findUnique({
    where: { id: registrationDbId },
    include: { event: true },
  });
  if (!reg) return { ok: false, error: "Registration not found." };
  if (user.role !== "SUPER_ADMIN" && reg.event.hostId !== user.id) {
    return { ok: false, error: "Not authorized for this event." };
  }

  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  let confirmUrl: string | undefined;
  if (["SELECTED", "DEADLINE_REMINDER", "REPLACEMENT_SELECTED"].includes(notifType)) {
    const deadline = reg.confirmationDeadline ?? new Date(Date.now() + 24 * 60 * 60 * 1000);
    const rawToken = await issueSelectionToken({
      registrationId: reg.id,
      eventId: reg.eventId,
      batchId: reg.selectionBatchId,
      expiresAt: deadline,
    });
    confirmUrl = `${siteUrl}/events/${reg.event.slug}/confirm/${rawToken}`;
  }

  const allowedTypes = new Set(["WAITLIST_CONFIRMED", "SELECTED", "DEADLINE_REMINDER", "RIDE_CONFIRMED"]);
  if (!allowedTypes.has(notifType)) {
    return { ok: false, error: "Unsupported notification type." };
  }

  const res = await sendBookingNotification({
    type: notifType as any,
    actionKey: `manual:${reg.id}:${Date.now()}`,
    eventId: reg.event.id,
    eventTitle: reg.event.title,
    eventSlug: reg.event.slug,
    eventDate: `${reg.event.startDate} to ${reg.event.endDate}`,
    eventTime: `${reg.event.startTime} – ${reg.event.endTime}`,
    eventLocation: reg.event.location,
    registrationDbId: reg.id,
    registrationCode: reg.registrationId,
    recipientEmail: reg.email,
    recipientName: reg.legalName || reg.fullName,
    confirmUrl,
    deadline: reg.confirmationDeadline,
    amount: reg.event.feeAmount,
    seatNumber: reg.seatNumber,
  });

  await logBookingAudit({
    eventId: reg.eventId,
    registrationId: reg.id,
    actorId: user.id,
    actorEmail: user.email,
    action: "NOTIFICATION_RESENT",
    details: `Sent ${notifType} to ${reg.email} (${res.ok ? "ok" : "failed"})`,
  });

  revalidateBookingViews(reg.event.slug);
  return res.ok
    ? { ok: true, message: `Notification (${notifType.replace(/_/g, " ")}) sent to ${reg.email}.` }
    : { ok: false, error: res.error || "Email delivery failed." };
}

export async function runExpirationSweepAction(_prev: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser();
  const eventId = String(f.get("eventId") || "").trim();
  if (!/^[a-f\d]{24}$/i.test(eventId)) return { ok: false, error: "Invalid event." };

  const event = await db.event.findUnique({ where: { id: eventId } });
  if (!event) return { ok: false, error: "Event not found." };
  if (user.role !== "SUPER_ADMIN" && event.hostId !== user.id) {
    return { ok: false, error: "Not authorized for this event." };
  }

  const count = await expireOverdueSelections(event.id);
  revalidateBookingViews(event.slug);
  return {
    ok: true,
    message: count > 0 ? `Marked ${count} overdue selection(s) as expired and reopened seats.` : "No overdue selections found.",
  };
}
