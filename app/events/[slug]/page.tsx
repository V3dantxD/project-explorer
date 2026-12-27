import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { computeBookingAvailability, expireOverdueSelections } from "@/lib/bookings";
import { appTimeZone, envVar } from "@/lib/env";
import Book from "@/components/Book";
import { Reveal } from "@/components/Motion";

type P = { params: Promise<{ slug: string }> };

const get = async ({ params }: P) =>
  db.event.findFirst({ where: { slug: (await params).slug, status: { in: ["APPROVED", "COMPLETED"] } } });

export async function generateMetadata(p: P) {
  const e = await get(p);
  if (!e) return {};
  const ogImg = e.coverImage.startsWith("/") ? `${envVar("SITE_URL", "http://localhost:3000")}${e.coverImage}` : e.coverImage;
  return { title: e.title, description: e.shortDescription, openGraph: { images: [ogImg] } };
}

export default async function Page(p: P) {
  const e = await get(p);
  if (!e) notFound();
  await expireOverdueSelections(e.id);
  const confirmedCount = await db.eventRegistration.count({
    where: { eventId: e.id, status: "CONFIRMED" },
  });
  const availability = computeBookingAvailability(e, confirmedCount);
  const f = (d: Date) => d.toLocaleString("en-IN", { timeZone: appTimeZone() });

  return (
    <main>
      <header className="relative flex min-h-[58vh] items-end overflow-hidden bg-ink text-mist">
        <img src={e.coverImage} alt={e.title} className="absolute inset-0 h-full w-full object-cover" />
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background: "linear-gradient(180deg, rgba(22,27,25,0.3) 0%, rgba(22,27,25,0.45) 45%, rgba(22,27,25,0.95) 100%)",
          }}
        />
        <div className="wrap relative z-10 w-full !py-14">
          <Link href="/events" className="font-display mb-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-mist/80 hover:text-white">
            ← All experiences
          </Link>
          <div className="mb-4 flex flex-wrap gap-2">
            <span className="font-display rounded-full bg-ember px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-white">
              {e.category}
            </span>
            <span className="font-display rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
              {availability.label}
            </span>
          </div>
          <h1 className="max-w-4xl text-4xl text-white md:text-6xl">{e.title}</h1>
          <p className="font-display mt-4 text-sm font-medium text-mist/85 md:text-base">
            {e.location} · {e.startDate} to {e.endDate} · {e.startTime} – {e.endTime}
          </p>
        </div>
      </header>

      <div className="wrap grid gap-10 lg:grid-cols-[1.8fr_1fr] lg:items-start">
        <div className="space-y-8">
          <Reveal>
            <div className="card p-7 md:p-9">
              <span className="eyebrow">Overview</span>
              <h2 className="mt-2 !mb-4 text-2xl md:text-3xl">The experience</h2>
              <p className="whitespace-pre-line leading-relaxed text-ink/85">{e.description}</p>
            </div>
          </Reveal>

          {e.details && (
            <Reveal delay={0.05}>
              <div className="card p-7 md:p-9">
                <span className="eyebrow">Preparation</span>
                <h3 className="mt-2 mb-4">Inclusions &amp; what to bring</h3>
                <p className="whitespace-pre-line leading-relaxed text-ink/85">{e.details}</p>
              </div>
            </Reveal>
          )}

          {e.faqs && (
            <Reveal delay={0.08}>
              <div className="card p-7 md:p-9">
                <span className="eyebrow">Good to know</span>
                <h3 className="mt-2 mb-4">Questions &amp; answers</h3>
                <p className="whitespace-pre-line leading-relaxed text-ink/85">{e.faqs}</p>
              </div>
            </Reveal>
          )}

          {e.gallery.length > 0 && (
            <Reveal delay={0.1}>
              <div>
                <span className="eyebrow">Gallery</span>
                <h3 className="mt-2 mb-4">Snapshots from the trail</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {e.gallery.map((g) => (
                    <div key={g} className="group overflow-hidden rounded-2xl border border-ink/10 bg-cream">
                      <img src={g} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:scale-105" />
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24">
          <Reveal>
            <div className="card p-7">
              <span className="eyebrow">Reserve Your Spot</span>
              <h3 className="mt-2 mb-5">Trip details</h3>
              <dl className="space-y-3 border-t border-ink/10 pt-4 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="font-display font-semibold text-ink/60">Location</dt>
                  <dd className="text-right font-medium">{e.location}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="font-display font-semibold text-ink/60">Dates</dt>
                  <dd className="text-right font-medium">{e.startDate} to {e.endDate}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="font-display font-semibold text-ink/60">Timing</dt>
                  <dd className="text-right font-medium">{e.startTime} – {e.endTime}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="font-display font-semibold text-ink/60">Capacity</dt>
                  <dd className="text-right font-medium">{e.maxParticipants} riders</dd>
                </div>
                <div className="border-t border-ink/10 pt-3">
                  <dt className="font-display text-xs font-semibold uppercase tracking-wider text-ink/60">Registration window</dt>
                  <dd className="mt-1 text-ink/85">{f(e.registrationStart)} to {f(e.registrationEnd)}</dd>
                </div>
              </dl>

              <div className="mt-6 space-y-3">
                <Book
                  slug={e.slug}
                  availability={availability}
                  feeAmount={e.feeAmount}
                  maxParticipants={e.maxParticipants}
                  label={e.ctaLabel}
                />
                {e.mapUrl && (
                  <a className="btn-outline w-full" href={e.mapUrl} target="_blank" rel="noreferrer">
                    Open in Google Maps ↗
                  </a>
                )}
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.08}>
            <div className="card p-7">
              <span className="eyebrow">Hosted By</span>
              <h3 className="mt-2">{e.organizerName}</h3>
              <div className="mt-4 space-y-2 text-sm">
                <p>
                  <a className="underline hover:text-ember" href={`mailto:${e.organizerEmail}`}>
                    {e.organizerEmail}
                  </a>
                </p>
                <p>
                  <a
                    className="underline hover:text-ember"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://instagram.com/${e.organizerInstagram}`}
                  >
                    @{e.organizerInstagram}
                  </a>
                </p>
              </div>
            </div>
          </Reveal>
        </aside>
      </div>
    </main>
  );
}
