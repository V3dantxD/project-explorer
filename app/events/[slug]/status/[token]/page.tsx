import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { expireOverdueSelections, hashToken } from "@/lib/bookings";
import { appTimeZone } from "@/lib/env";
import { Reveal } from "@/components/Motion";

const statusLabel: Record<string, string> = {
  WAITLISTED: "Waitlisted",
  SELECTED: "Selected — Complete Final Form",
  FORM_SUBMITTED: "Form Submitted — Upload Payment Proof",
  PAYMENT_REVIEW: "Payment Under Verification",
  CONFIRMED: "Confirmed",
  EXPIRED: "Selection Expired",
  REJECTED: "Rejected",
};

export default async function PersonalStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<{ registered?: string }>;
}) {
  const { slug, token } = await params;
  const { registered } = await searchParams;
  const tokenHash = hashToken(token);

  const reg = await db.eventRegistration.findFirst({
    where: { statusLookupTokenHash: tokenHash },
    include: { event: true },
  });
  if (!reg || reg.event.slug !== slug) notFound();

  await expireOverdueSelections(reg.eventId);
  const fresh = await db.eventRegistration.findUnique({
    where: { id: reg.id },
    include: { event: true },
  });
  if (!fresh) notFound();

  const fmt = (d?: Date | null) =>
    d ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: appTimeZone() }) : "—";

  return (
    <main>
      <section className="bg-ink text-mist">
        <div className="wrap !py-14">
          <Reveal immediate>
            <span className="eyebrow">Registration Status</span>
            <h2 className="mt-2 !mb-3 text-white">{fresh.event.title}</h2>
            <p className="font-display text-sm text-mist/75">
              Registration ID: <span className="font-mono font-bold text-white">{fresh.registrationId}</span>
            </p>
          </Reveal>
        </div>
      </section>

      <section className="wrap !pt-10">
        <div className="mx-auto max-w-2xl space-y-6">
          {registered === "1" && (
            <div role="status" className="rounded-2xl border border-emerald-700/25 bg-emerald-50 p-6 text-emerald-950 shadow-sm">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-emerald-800">
                Waitlist Confirmed
              </span>
              <p className="mt-2 text-lg font-semibold">
                You&apos;re successfully added to the waitlist! We&apos;ll notify you if you&apos;re selected for this experience.
              </p>
              <p className="mt-2 text-sm text-emerald-900/80">
                Bookmark this page or keep your Registration ID (<strong>{fresh.registrationId}</strong>) to check your status anytime.
              </p>
            </div>
          )}

          <div className="card p-7 md:p-9">
            <span className="eyebrow">Current Status</span>
            <h3 className="mt-2">{statusLabel[fresh.status] || fresh.status}</h3>
            <dl className="mt-6 space-y-3 border-t border-ink/10 pt-5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="font-display font-semibold text-ink/60">Registration ID</dt>
                <dd className="font-mono font-bold">{fresh.registrationId}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-display font-semibold text-ink/60">Participant</dt>
                <dd className="font-medium">{fresh.legalName || fresh.fullName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-display font-semibold text-ink/60">Registered At</dt>
                <dd>{fmt(fresh.registeredAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-display font-semibold text-ink/60">Payment Status</dt>
                <dd className="font-medium">{fresh.paymentStatus.replace(/_/g, " ")}</dd>
              </div>
              {fresh.confirmationDeadline && ["SELECTED", "FORM_SUBMITTED"].includes(fresh.status) && (
                <div className="flex justify-between gap-4">
                  <dt className="font-display font-semibold text-ink/60">Confirmation Deadline</dt>
                  <dd className="font-semibold text-ember">{fmt(fresh.confirmationDeadline)}</dd>
                </div>
              )}
              {fresh.seatNumber && (
                <div className="flex justify-between gap-4">
                  <dt className="font-display font-semibold text-ink/60">Confirmed Seat</dt>
                  <dd className="font-display font-bold text-emerald-800">#{fresh.seatNumber}</dd>
                </div>
              )}
            </dl>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={`/events/${fresh.event.slug}`} className="btn-outline">
                Back to Experience
              </Link>
              {["SELECTED", "FORM_SUBMITTED"].includes(fresh.status) && (
                <Link href="/registrations/status" className="btn">
                  Need your confirmation link?
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
