"use client";
import { useActionState, useState } from "react";
import {
  submitConfirmationDetails,
  submitPaymentProof,
  type ActionState,
} from "@/app/booking-actions";

const initialState: ActionState = {};

export default function ConfirmRegistrationClient({
  slug,
  token,
  reg,
  event,
  latestSubmission,
  deadlineText,
  deadlinePassed,
}: {
  slug: string;
  token: string;
  reg: {
    registrationId: string;
    fullName: string;
    legalName: string | null;
    email: string;
    phone: string;
    age: number;
    city: string;
    bikeModel: string;
    bikeRegistrationNumber: string | null;
    drivingLicenceNumber: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    medicalInfo: string | null;
    additionalDetails: string | null;
    status: string;
    paymentStatus: string;
    seatNumber: number | null;
  };
  event: {
    title: string;
    feeAmount: number;
    paymentQrImage: string;
    paymentInstructions: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    location: string;
    organizerName: string;
    organizerEmail: string;
  };
  latestSubmission: {
    id: string;
    status: string;
    transactionReference: string;
    rejectionReason: string | null;
    submittedAt: string;
  } | null;
  deadlineText: string;
  deadlinePassed: boolean;
}) {
  const [formState, formAction, formPending] = useActionState(submitConfirmationDetails, initialState);
  const [payState, payAction, payPending] = useActionState(submitPaymentProof, initialState);
  const [editingDetails, setEditingDetails] = useState(reg.status === "SELECTED");

  if (reg.status === "CONFIRMED") {
    return (
      <div className="card mx-auto max-w-2xl p-8 md:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-900">
          Participation Confirmed
        </div>
        <h3 className="mt-4 text-3xl">You&apos;re confirmed for {event.title}!</h3>
        <p className="mt-2 text-ink/75">
          Your registration and payment have been verified by the organizer. Keep your Registration ID handy at check-in.
        </p>

        <dl className="mt-6 space-y-3 border-t border-ink/10 pt-5 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="font-display font-semibold text-ink/60">Registration ID</dt>
            <dd className="font-mono font-bold">{reg.registrationId}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-display font-semibold text-ink/60">Confirmed Seat</dt>
            <dd className="font-display text-base font-bold text-emerald-800">
              {reg.seatNumber ? `#${reg.seatNumber}` : "Confirmed"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-display font-semibold text-ink/60">Participant</dt>
            <dd className="font-medium">{reg.legalName || reg.fullName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-display font-semibold text-ink/60">Bike &amp; Reg No</dt>
            <dd className="font-medium">
              {reg.bikeModel} {reg.bikeRegistrationNumber ? `(${reg.bikeRegistrationNumber})` : ""}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-display font-semibold text-ink/60">Schedule</dt>
            <dd className="text-right">
              {event.startDate} to {event.endDate} · {event.startTime} – {event.endTime}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-display font-semibold text-ink/60">Location</dt>
            <dd className="text-right">{event.location}</dd>
          </div>
        </dl>
      </div>
    );
  }

  const showPaymentSection = reg.status === "FORM_SUBMITTED" || reg.status === "PAYMENT_REVIEW";
  const canSubmitPayment =
    reg.status === "FORM_SUBMITTED" &&
    ["PENDING", "REJECTED"].includes(reg.paymentStatus) &&
    !deadlinePassed;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="rounded-2xl border border-ink/10 bg-cream px-5 py-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Registration ID: <strong className="font-mono">{reg.registrationId}</strong> · Selected riders must complete
            both final registration &amp; payment before seat confirmation.
          </span>
          <span className="font-display rounded-full bg-ember/10 px-3 py-1 text-xs font-bold text-ember">
            Deadline: {deadlineText}
          </span>
        </div>
      </div>

      {(!showPaymentSection || editingDetails) && (
        <form action={formAction} className="card grid gap-5 p-6 sm:grid-cols-2 md:p-8">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="token" value={token} />

          <div className="sm:col-span-2">
            <span className="eyebrow">Step 2 · Participant Details</span>
            <h3 className="mt-1">Complete Final Registration</h3>
            <p className="mt-1 text-sm text-ink/70">
              Review and update your details below. Simply being selected does not confirm your seat until payment is verified.
            </p>
          </div>

          {formState.error && (
            <div role="alert" className="rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember sm:col-span-2">
              {formState.error}
            </div>
          )}
          {formState.message && (
            <div role="status" className="rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 sm:col-span-2">
              {formState.message}
            </div>
          )}

          <label className="font-display text-sm font-semibold text-ink/85">
            Full Legal Name
            <input name="legalName" type="text" required defaultValue={reg.legalName || reg.fullName} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Email Address
            <input name="email" type="email" required defaultValue={reg.email} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Phone Number
            <input name="phone" type="tel" required defaultValue={reg.phone} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Age
            <input name="age" type="number" required min={16} max={99} defaultValue={reg.age} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            City
            <input name="city" type="text" required defaultValue={reg.city} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Bike Model
            <input name="bikeModel" type="text" required defaultValue={reg.bikeModel} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Bike Registration Number
            <input
              name="bikeRegistrationNumber"
              type="text"
              required
              placeholder="GJ01AB1234"
              defaultValue={reg.bikeRegistrationNumber || ""}
            />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Driving Licence Number (if applicable)
            <input
              name="drivingLicenceNumber"
              type="text"
              placeholder="GJ01 20200012345"
              defaultValue={reg.drivingLicenceNumber || ""}
            />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Emergency Contact Name
            <input
              name="emergencyContactName"
              type="text"
              required
              defaultValue={reg.emergencyContactName || ""}
            />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85">
            Emergency Contact Phone
            <input
              name="emergencyContactPhone"
              type="tel"
              required
              defaultValue={reg.emergencyContactPhone || ""}
            />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85 sm:col-span-2">
            Relevant Medical / Allergy / Emergency Info (optional)
            <textarea name="medicalInfo" rows={2} defaultValue={reg.medicalInfo || ""} />
          </label>

          <label className="font-display text-sm font-semibold text-ink/85 sm:col-span-2">
            Additional Trip-Specific Information (optional)
            <textarea name="additionalDetails" rows={2} defaultValue={reg.additionalDetails || ""} />
          </label>

          <div className="flex flex-wrap gap-3 pt-2 sm:col-span-2">
            <button type="submit" disabled={formPending} className="btn">
              {formPending ? "Saving details..." : reg.status === "SELECTED" ? "Save & Proceed to Payment" : "Update Details"}
            </button>
            {showPaymentSection && (
              <button type="button" onClick={() => setEditingDetails(false)} className="btn-outline">
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {showPaymentSection && (
        <div className="card space-y-6 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/10 pb-5">
            <div>
              <span className="eyebrow">Step 3 · Manual UPI Payment</span>
              <h3 className="mt-1">Complete Payment Verification</h3>
            </div>
            {reg.status === "FORM_SUBMITTED" && !editingDetails && (
              <button type="button" onClick={() => setEditingDetails(true)} className="btn-outline !py-2 !text-xs">
                Edit Participant Details
              </button>
            )}
          </div>

          <dl className="grid gap-4 rounded-2xl border border-ink/10 bg-mist/60 p-5 sm:grid-cols-2 text-sm">
            <div>
              <dt className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">Experience</dt>
              <dd className="mt-1 font-semibold">{event.title}</dd>
            </div>
            <div>
              <dt className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">Participant</dt>
              <dd className="mt-1 font-semibold">{reg.legalName || reg.fullName}</dd>
            </div>
            <div>
              <dt className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">Amount Payable</dt>
              <dd className="font-display mt-1 text-xl font-extrabold text-ember">
                {event.feeAmount > 0 ? `INR ${event.feeAmount.toLocaleString("en-IN")}` : "INR 0 (Free)"}
              </dd>
            </div>
            <div>
              <dt className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">Payment Status</dt>
              <dd className="font-display mt-1 font-bold">{reg.paymentStatus.replace(/_/g, " ")}</dd>
            </div>
          </dl>

          {reg.paymentStatus === "REJECTED" && latestSubmission?.rejectionReason && (
            <div role="alert" className="rounded-xl border border-ember/35 bg-ember/10 p-4 text-sm text-ink">
              <p className="font-display font-bold text-ember">Previous Payment Proof Rejected</p>
              <p className="mt-1">Reason: {latestSubmission.rejectionReason}</p>
              {!deadlinePassed && (
                <p className="mt-1 text-xs text-ink/75">
                  Please upload a corrected payment screenshot before {deadlineText}.
                </p>
              )}
            </div>
          )}

          {reg.status === "PAYMENT_REVIEW" ? (
            <div className="space-y-5">
              <div role="status" className="rounded-2xl border border-emerald-700/20 bg-emerald-50 p-5 text-emerald-950">
                <p className="font-display text-sm font-bold uppercase tracking-wider text-emerald-800">
                  Submission Received
                </p>
                <p className="mt-2 font-medium">
                  Your payment proof has been submitted successfully. The organizer will verify your payment and confirm your participation.
                </p>
              </div>
              {latestSubmission && (
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <p className="font-display mb-3 text-xs font-bold uppercase tracking-wider text-ink/60">
                    Uploaded Payment Proof {latestSubmission.transactionReference ? `· Ref: ${latestSubmission.transactionReference}` : ""}
                  </p>
                  <img
                    src={`/api/booking/proof/${latestSubmission.id}?token=${encodeURIComponent(token)}`}
                    alt="Submitted payment screenshot"
                    className="max-h-72 rounded-xl border border-ink/10 object-contain"
                  />
                </div>
              )}
            </div>
          ) : canSubmitPayment ? (
            <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start">
              <div className="rounded-2xl border border-ink/10 bg-white p-4 text-center">
                {event.paymentQrImage ? (
                  <>
                    <img
                      src={event.paymentQrImage}
                      alt="Organizer payment QR code"
                      className="mx-auto h-52 w-52 rounded-lg object-contain"
                    />
                    <p className="font-display mt-2 text-xs font-bold uppercase tracking-wider text-ink/60">
                      Scan with any UPI app
                    </p>
                  </>
                ) : (
                  <p className="max-w-[200px] py-10 text-sm text-ink/70">
                    No QR image uploaded. Follow the payment instructions or contact {event.organizerEmail}.
                  </p>
                )}
              </div>

              <form action={payAction} className="space-y-4">
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="token" value={token} />

                {event.paymentInstructions && (
                  <div className="rounded-xl border border-ink/10 bg-mist/60 p-4 text-sm">
                    <p className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">
                      Payment Instructions
                    </p>
                    <p className="mt-1 whitespace-pre-line">{event.paymentInstructions}</p>
                  </div>
                )}

                {payState.error && (
                  <div role="alert" className="rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
                    {payState.error}
                  </div>
                )}
                {payState.message && (
                  <div role="status" className="rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                    {payState.message}
                  </div>
                )}

                <label className="font-display block text-sm font-semibold text-ink/85">
                  UPI Transaction / Reference ID (optional)
                  <input
                    name="transactionReference"
                    type="text"
                    maxLength={80}
                    placeholder="e.g. 436012345678"
                  />
                </label>

                <label className="font-display block text-sm font-semibold text-ink/85">
                  Upload Payment Screenshot (JPG, PNG or WebP, max 5 MB)
                  <input
                    name="screenshot"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                  />
                </label>

                <button type="submit" disabled={payPending} className="btn w-full sm:w-auto">
                  {payPending ? "Uploading proof..." : "Submit Payment Proof"}
                </button>
              </form>
            </div>
          ) : (
            <div role="alert" className="rounded-xl border border-ember/30 bg-ember/10 p-4 text-sm text-ember">
              The confirmation deadline ({deadlineText}) has expired. Contact {event.organizerEmail} if you need assistance.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
