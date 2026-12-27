import Link from "next/link";
import { db } from "@/lib/db";
import { confirmedCountsByEvent, past, upcoming } from "@/lib/events";
import EventCard from "@/components/EventCard";
import { content, defaultReviews } from "@/lib/content";
import Reviews from "@/components/Reviews";
import HomeHero from "@/components/HomeHero";
import { Reveal, StaggerGrid, StaggerItem } from "@/components/Motion";

export default async function Home() {
  const [u, p, allReviews, c] = await Promise.all([
    upcoming(),
    past(),
    db.review.findMany({ orderBy: { order: "asc" } }).catch((err) => {
      console.error("Failed to fetch reviews:", err);
      return [];
    }),
    content(),
  ]);
  const counts = await confirmedCountsByEvent(u.map((e) => e.id));
  const reviews = allReviews.length
    ? allReviews.filter((r) => r.active)
    : defaultReviews.map((r, i) => ({ id: `default-${i}`, name: r.name, text: r.text, event: r.event }));

  return (
    <main>
      <HomeHero heroTitle={c.heroTitle} heroText={c.heroText} />

      <section className="wrap">
        <Reveal>
          <div className="grid gap-10 border-b border-ink/10 pb-16 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <span className="eyebrow">The Manifesto</span>
              <h2 className="mt-3 !mb-0">Small groups. Wild places. Stories you keep.</h2>
            </div>
            <p className="text-lg leading-relaxed text-ink/80 md:col-span-5">{c.intro}</p>
          </div>
        </Reveal>

        <StaggerGrid className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            ["01", "Curated Trails", "Offbeat coastal walks, ridge camps, and mist trails scouted firsthand."],
            ["02", "Reviewed Hosts", "Local naturalists, mountaineers, and hosts vetted for care and craft."],
            ["03", "Real Community", "Arrive solo or with friends—leave with stories that outlast the weekend."],
          ].map(([num, title, desc]) => (
            <StaggerItem key={num}>
              <div className="card h-full p-7 hover:-translate-y-1 hover:shadow-soft">
                <span className="font-display text-xs font-bold tracking-[0.2em] text-ember">{num}</span>
                <h3 className="mt-3">{title}</h3>
                <p className="mt-2 text-base leading-relaxed text-ink/75">{desc}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </section>

      <section className="wrap !pt-6">
        <Reveal>
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="eyebrow">Next Departures</span>
              <h2 className="mt-2 !mb-0">Upcoming experiences</h2>
            </div>
            <Link className="btn-outline" href="/events">
              View all upcoming →
            </Link>
          </div>
        </Reveal>

        {u.length ? (
          <StaggerGrid className="grid gap-8 md:grid-cols-2">
            {u.map((e) => (
              <StaggerItem key={e.id}>
                <EventCard e={e} confirmedCount={counts[e.id] || 0} />
              </StaggerItem>
            ))}
          </StaggerGrid>
        ) : (
          <Reveal>
            <div className="card p-10 text-center">
              <p className="text-lg text-ink/75">New experiences are being planned. Check back soon.</p>
            </div>
          </Reveal>
        )}
      </section>

      <section className="relative overflow-hidden bg-ink text-mist">
        <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-96 w-96 rounded-full bg-ember/15 blur-3xl" />
        <div className="wrap relative">
          <Reveal>
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="eyebrow">Field Archive</span>
                <h2 className="mt-2 !mb-0 text-white">Past experiences</h2>
              </div>
              <Link className="btn-ghost text-white" href="/events?tab=past">
                Browse archive →
              </Link>
            </div>
          </Reveal>

          {p.length ? (
            <StaggerGrid className="grid gap-8 md:grid-cols-3">
              {p.slice(0, 3).map((e) => (
                <StaggerItem key={e.id}>
                  <EventCard e={e} past />
                </StaggerItem>
              ))}
            </StaggerGrid>
          ) : (
            <p className="text-mist/70">Completed trips will appear here.</p>
          )}
        </div>
      </section>

      <Reviews items={reviews} />
    </main>
  );
}
