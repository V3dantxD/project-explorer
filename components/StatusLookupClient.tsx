"use client";
import Link from "next/link";
import { useActionState } from "react";
import { lookupRegistrationStatus, type ActionState } from "@/app/booking-actions";

const initialState: ActionState = {};

const statusLabel: Record<string, string> = {
  WAITLISTED: "Waitlisted",
  SELECTED: "Selected — Complete Form",
  FORM_SUBMITTED: "Form Submitted — Payment Pending",
  PAYMENT_REVIEW: "Payment Under Verification",
  CONFIRMED: "Confirmed",
  EXPIRED: "Selection Expired",
  REJECTED: "Rejected",
};

export default function StatusLookupClient() {
  const [state, formAction, pending] = useActionState(lookupRegistrationStatus, initialState);
  const info = state.data;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <form action={formAction} className="card space-y-4 p-6 md:p-8">
        {state.error && (
          <div role="alert" className="rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
            {state.error}
          </div>
        )}
        {state.message && (
          <div role="status" className="rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {state.message}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="font-display text-sm font-semibold text-ink/85">
            Registration ID
            <input name="registrationId" type="text" required placeholder="PX-2026-A1B2C3" defaultValue={info?.registrationId || ""} />
          </label>
          <label className="font-display text-sm font-semibold text-ink/85">
            Registered Email
            <input name="email" type="email" required placeholder="you@example.com" />
          </label>
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <button type="submit" disabled={pending} className="btn">
            {pending ? "Checking..." : "Check Status"}
          </button>
          {info && ["SELECTED", "FORM_SUBMITTED"].includes(info.status) && (
            <button type="submit" name="intent" value="resend-link" disabled={pending} className="btn-outline">
              Email My Confirmation Link
            </button>
          )}
        </div>
      </form>

      {info && (
        <div className="card p-6 md:p-8">
          <span className="eyebrow">Registration Summary</span>
          <h3 className="mt-2">{info.eventTitle}</h3>
          <dl className="mt-5 space-y-3 border-t border-ink/10 pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="font-display font-semibold text-ink/60">Registration ID</dt>
              <dd className="font-mono font-bold">{info.registrationId}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-display font-semibold text-ink/60">Participant</dt>
              <dd className="font-medium">{info.fullName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-display font-semibold text-ink/60">Registration Status</dt>
              <dd className="font-display font-bold text-ember">{statusLabel[info.status] || info.status}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-display font-semibold text-ink/60">Payment Status</dt>
              <dd className="font-medium">{info.paymentStatus.replace(/_/g, " ")}</dd>
            </div>
            {info.seatNumber && (
              <div className="flex justify-between gap-4">
                <dt className="font-display font-semibold text-ink/60">Confirmed Seat</dt>
                <dd className="font-display font-bold text-emerald-800">#{info.seatNumber}</dd>
              </div>
            )}
          </dl>
          <div className="mt-6">
            <Link href={`/events/${info.eventSlug}`} className="btn-outline">
              View Experience Page →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
