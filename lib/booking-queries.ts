import { db } from "./db";
import { expireOverdueSelections } from "./bookings";

export type SerializedRegistration = {
  id: string;
  registrationId: string;
  fullName: string;
  legalName: string | null;
  email: string;
  phone: string;
  instagram: string;
  city: string;
  age: number;
  bikeModel: string;
  ridingExperience: string;
  bikeRegistrationNumber: string | null;
  drivingLicenceNumber: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  medicalInfo: string | null;
  additionalDetails: string | null;
  status: string;
  paymentStatus: string;
  seatNumber: number | null;
  registeredAt: string;
  selectedAt: string | null;
  formSubmittedAt: string | null;
  confirmedAt: string | null;
  confirmationDeadline: string | null;
  expiredAt: string | null;
};

export type SerializedBatch = {
  id: string;
  selectionType: string;
  selectionCount: number;
  selectedCount: number;
  createdByEmail: string;
  note: string;
  createdAt: string;
};

export type SerializedSubmission = {
  id: string;
  registrationDbId: string;
  registrationCode: string;
  participantName: string;
  participantEmail: string;
  registrationStatus: string;
  amount: number;
  transactionReference: string;
  status: string;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedByEmail: string | null;
};

export type SerializedAudit = {
  id: string;
  actorEmail: string;
  action: string;
  details: string;
  createdAt: string;
};

export async function loadBookingDashboard(user: { id: string; role: string }, selectedEventId?: string) {
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const events = await db.event.findMany({
    where: isSuperAdmin ? {} : { hostId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      startDate: true,
      status: true,
      bookingEnabled: true,
      bookingStatus: true,
      maxParticipants: true,
      selectionCount: true,
      confirmationDeadlineHours: true,
      feeAmount: true,
      hostCanSelect: true,
    },
  });

  if (!events.length) {
    return { events: [], selectedEvent: null, data: null };
  }

  const activeEvent = events.find((e) => e.id === selectedEventId) || events[0];
  await expireOverdueSelections(activeEvent.id);

  const [regs, batches, submissions, auditLogs] = await Promise.all([
    db.eventRegistration.findMany({
      where: { eventId: activeEvent.id },
      orderBy: { registeredAt: "desc" },
    }),
    db.selectionBatch.findMany({
      where: { eventId: activeEvent.id },
      orderBy: { createdAt: "desc" },
    }),
    db.paymentSubmission.findMany({
      where: { eventId: activeEvent.id },
      orderBy: { submittedAt: "desc" },
      include: {
        registration: {
          select: {
            registrationId: true,
            fullName: true,
            legalName: true,
            email: true,
            status: true,
          },
        },
      },
    }),
    db.bookingAuditLog.findMany({
      where: { eventId: activeEvent.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const totalWaitlist = regs.filter((r) => r.status === "WAITLISTED").length;
  const awaitingConfirmation = regs.filter((r) => ["SELECTED", "FORM_SUBMITTED"].includes(r.status)).length;
  const confirmedParticipants = regs.filter((r) => r.status === "CONFIRMED").length;
  const paymentVerificationPending = regs.filter((r) => r.status === "PAYMENT_REVIEW").length;
  const totalSelected = regs.filter((r) =>
    ["SELECTED", "FORM_SUBMITTED", "PAYMENT_REVIEW", "CONFIRMED"].includes(r.status),
  ).length;
  const paymentPending = regs.filter(
    (r) => ["SELECTED", "FORM_SUBMITTED"].includes(r.status) && r.paymentStatus === "PENDING",
  ).length;
  const paymentApproved = submissions.filter((s) => s.status === "APPROVED").length;
  const paymentRejected = submissions.filter((s) => s.status === "REJECTED").length;
  const expiredSelections = regs.filter((r) => r.status === "EXPIRED").length;
  const activeHolds = awaitingConfirmation + paymentVerificationPending;
  const availableSeats = Math.max(0, activeEvent.maxParticipants - confirmedParticipants);
  const openForSelection = Math.max(0, activeEvent.maxParticipants - confirmedParticipants - activeHolds);

  const serializedRegs: SerializedRegistration[] = regs.map((r) => ({
    id: r.id,
    registrationId: r.registrationId,
    fullName: r.fullName,
    legalName: r.legalName,
    email: r.email,
    phone: r.phone,
    instagram: r.instagram,
    city: r.city,
    age: r.age,
    bikeModel: r.bikeModel,
    ridingExperience: r.ridingExperience,
    bikeRegistrationNumber: r.bikeRegistrationNumber,
    drivingLicenceNumber: r.drivingLicenceNumber,
    emergencyContactName: r.emergencyContactName,
    emergencyContactPhone: r.emergencyContactPhone,
    medicalInfo: r.medicalInfo,
    additionalDetails: r.additionalDetails,
    status: r.status,
    paymentStatus: r.paymentStatus,
    seatNumber: r.seatNumber,
    registeredAt: r.registeredAt.toISOString(),
    selectedAt: r.selectedAt?.toISOString() ?? null,
    formSubmittedAt: r.formSubmittedAt?.toISOString() ?? null,
    confirmedAt: r.confirmedAt?.toISOString() ?? null,
    confirmationDeadline: r.confirmationDeadline?.toISOString() ?? null,
    expiredAt: r.expiredAt?.toISOString() ?? null,
  }));

  const serializedBatches: SerializedBatch[] = batches.map((b) => ({
    id: b.id,
    selectionType: b.selectionType,
    selectionCount: b.selectionCount,
    selectedCount: b.selectedCount,
    createdByEmail: b.createdByEmail,
    note: b.note,
    createdAt: b.createdAt.toISOString(),
  }));

  const serializedSubmissions: SerializedSubmission[] = submissions.map((s) => ({
    id: s.id,
    registrationDbId: s.registrationId,
    registrationCode: s.registration.registrationId,
    participantName: s.registration.legalName || s.registration.fullName,
    participantEmail: s.registration.email,
    registrationStatus: s.registration.status,
    amount: s.amount,
    transactionReference: s.transactionReference,
    status: s.status,
    rejectionReason: s.rejectionReason,
    submittedAt: s.submittedAt.toISOString(),
    reviewedAt: s.reviewedAt?.toISOString() ?? null,
    reviewedByEmail: s.reviewedByEmail,
  }));

  const serializedAudits: SerializedAudit[] = auditLogs.map((a) => ({
    id: a.id,
    actorEmail: a.actorEmail,
    action: a.action,
    details: a.details,
    createdAt: a.createdAt.toISOString(),
  }));

  return {
    events,
    selectedEvent: activeEvent,
    data: {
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
      },
      registrations: serializedRegs,
      batches: serializedBatches,
      submissions: serializedSubmissions,
      auditLogs: serializedAudits,
    },
  };
}
