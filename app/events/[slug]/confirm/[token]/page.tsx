import Link from "next/link";
import { db } from "@/lib/db";
import { expireOverdueSelections, hashToken } from "@/lib/bookings";
import { appTimeZone } from "@/lib/env";
import ConfirmRegistrationClient from "@/components/ConfirmRegistrationClient";
import { Reveal } from "@/components/Motion";

export default async function ConfirmPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  const tokenRow = await db.selectionToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      registration: {
        include: {
          event: true,
        },
      },
    },
  });

  if (!tokenRow || tokenRow.registration.event.slug !== slug) {
    return (
      <main className="wrap">
        <div className="card mx-auto max-w-lg p-10 text-center">
          <span className="eyebrow">Invalid Link</span>
          <h2 className="mt-2 mb-3">Confirmation link not found</h2>
          <p className="mb-6 text-ink/75">
            This confirmation link is invalid or has been replaced by a newer link. Check your latest email or look up your registration status.
          </p>
          <Link href="/registrations/status" className="btn">
            Check Registration Status
          </Link>
        </div>
      </main>
    );
  }

  await expireOverdueSelections(tokenRow.eventId);
  const freshReg = await db.eventRegistration.findUnique({
    where: { id: tokenRow.registrationId },
    include: {
      event: true,
      paymentSubmissions: {
        orderBy: { submittedAt: "desc" },
        take: 1,
      },
    },
  });

  if (!freshReg) {
    return (
      <main className="wrap">
        <div className="card mx-auto max-w-lg p-10 text-center">
          <h2 className="mb-3">Registration not found</h2>
          <Link href="/events" className="btn">Browse Events</Link>
        </div>
      </main>
    );
  }

  const deadlinePassed = Boolean(freshReg.confirmationDeadline && freshReg.confirmationDeadline.getTime() < Date.now());
  const isExpiredOrRevoked =
    freshReg.status === "EXPIRED" ||
    freshReg.status === "REJECTED" ||
    Boolean(tokenRow.revokedAt && freshReg.status !== "CONFIRMED");

  if (isExpiredOrRevoked) {
    return (
      <main className="wrap">
        <div className="card mx-auto max-w-lg p-10 text-center">
          <span className="eyebrow">Link Closed</span>
          <h2 className="mt-2 mb-3">
            {freshReg.status === "EXPIRED" ? "Selection Deadline Expired" : "Link No Longer Active"}
          </h2>
          <p className="mb-6 text-ink/75">
            {freshReg.status === "EXPIRED"
              ? "Your confirmation window closed before payment was submitted, so the reserved seat reopened for the waitlist."
              : "This confirmation link is no longer active. If a newer link was sent to your email, please use the latest email."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={`/events/${freshReg.event.slug}`} className="btn-outline">
              View Experience
            </Link>
            <Link href="/registrations/status" className="btn">
              Check Status
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const deadlineText = freshReg.confirmationDeadline
    ? freshReg.confirmationDeadline.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: appTimeZone(),
      })
    : "Until capacity filled";

  const latest = freshReg.paymentSubmissions[0];

  return (
    <main>
      <section className="bg-ink text-mist">
        <div className="wrap !py-14">
          <Reveal immediate>
            <span className="eyebrow">Selected Participant Confirmation</span>
            <h2 className="mt-2 !mb-3 text-white">{freshReg.event.title}</h2>
            <p className="font-display text-sm text-mist/80">
              {freshReg.event.location} · {freshReg.event.startDate} to {freshReg.event.endDate}
            </p>
          </Reveal>
        </div>
      </section>

      <section className="wrap !pt-10">
        <ConfirmRegistrationClient
          slug={slug}
          token={token}
          reg={{
            registrationId: freshReg.registrationId,
            fullName: freshReg.fullName,
            legalName: freshReg.legalName,
            email: freshReg.email,
            phone: freshReg.phone,
            age: freshReg.age,
            city: freshReg.city,
            bikeModel: freshReg.bikeModel,
            bikeRegistrationNumber: freshReg.bikeRegistrationNumber,
            drivingLicenceNumber: freshReg.drivingLicenceNumber,
            emergencyContactName: freshReg.emergencyContactName,
            emergencyContactPhone: freshReg.emergencyContactPhone,
            medicalInfo: freshReg.medicalInfo,
            additionalDetails: freshReg.additionalDetails,
            status: freshReg.status,
            paymentStatus: freshReg.paymentStatus,
            seatNumber: freshReg.seatNumber,
          }}
          event={{
            title: freshReg.event.title,
            feeAmount: freshReg.event.feeAmount,
            paymentQrImage: freshReg.event.paymentQrImage,
            paymentInstructions: freshReg.event.paymentInstructions,
            startDate: freshReg.event.startDate,
            endDate: freshReg.event.endDate,
            startTime: freshReg.event.startTime,
            endTime: freshReg.event.endTime,
            location: freshReg.event.location,
            organizerName: freshReg.event.organizerName,
            organizerEmail: freshReg.event.organizerEmail,
          }}
          latestSubmission={
            latest
              ? {
                  id: latest.id,
                  status: latest.status,
                  transactionReference: latest.transactionReference,
                  rejectionReason: latest.rejectionReason,
                  submittedAt: latest.submittedAt.toISOString(),
                }
              : null
          }
          deadlineText={deadlineText}
          deadlinePassed={deadlinePassed}
        />
      </section>
    </main>
  );
}
