import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { computeBookingAvailability, expireOverdueSelections } from "@/lib/bookings";
import WaitlistForm from "@/components/WaitlistForm";
import { Reveal } from "@/components/Motion";

export default async function RegisterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await db.event.findFirst({ where: { slug, status: "APPROVED" } });
  if (!event) notFound();

  await expireOverdueSelections(event.id);
  const confirmedCount = await db.eventRegistration.count({
    where: { eventId: event.id, status: "CONFIRMED" },
  });
  const availability = computeBookingAvailability(event, confirmedCount);

  return (
    <main>
      <section className="bg-ink text-mist">
        <div className="wrap !py-14">
          <Link href={`/events/${event.slug}`} className="font-display mb-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-mist/75 hover:text-white">
            ← Back to experience
          </Link>
          <span className="eyebrow block">Waitlist Registration</span>
          <h2 className="mt-2 !mb-3 text-white">{event.title}</h2>
          <p className="font-display text-sm text-mist/80">
            {event.location} · {event.startDate} · Max {event.maxParticipants} seats ·{" "}
            {event.feeAmount > 0 ? `Fee: INR ${event.feeAmount.toLocaleString("en-IN")}` : "Free"}
          </p>
        </div>
      </section>

      <section className="wrap !pt-10">
        {availability.canRegister ? (
          <div className="mx-auto max-w-3xl">
            <Reveal immediate>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-cream px-5 py-4 text-sm">
                <span>
                  Step 1 of 3: Join the waitlist. Selected riders will be invited via email to finalize details &amp; payment.
                </span>
                <Link href="/registrations/status" className="font-display font-bold text-ember underline">
                  Already registered?
                </Link>
              </div>
              <WaitlistForm slug={event.slug} />
            </Reveal>
          </div>
        ) : (
          <div className="card mx-auto max-w-xl p-10 text-center">
            <span className="eyebrow">Status</span>
            <h3 className="mt-2">{availability.label}</h3>
            <p className="mt-3 text-ink/75">
              This experience is currently not accepting new waitlist registrations.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href={`/events/${event.slug}`} className="btn-outline">
                Back to experience
              </Link>
              <Link href="/registrations/status" className="btn">
                Check existing status
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
