import Link from "next/link";
import { confirmedCountsByEvent, past, upcoming } from "@/lib/events";
import EventCard from "@/components/EventCard";
import EventSearch from "@/components/EventSearch";
import { Reveal, StaggerGrid, StaggerItem } from "@/components/Motion";

export default async function Events({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; category?: string }>;
}) {
  const { tab, q = "", category = "" } = await searchParams;
  const isPast = tab === "past";
  const all = await (isPast ? past() : upcoming());
  const counts = isPast ? {} : await confirmedCountsByEvent(all.map((e) => e.id));
  const list = all.filter(
    (e) =>
      (!category || e.category === category) &&
      `${e.title} ${e.location}`.toLowerCase().includes(q.toLowerCase()),
  );
  const categories = [...new Set(all.map((e) => e.category))];

  return (
    <main>
      <section className="relative overflow-hidden bg-ink text-mist">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-ember/15 blur-3xl" />
        <div className="wrap relative !pt-14 !pb-20">
          <Reveal immediate>
            <span className="eyebrow">Expedition Directory</span>
            <h2 className="mt-3 !mb-4 text-white">Experiences</h2>
            <p className="max-w-xl text-lg text-mist/75">
              {isPast
                ? "Look back at past journeys across trails, coasts, and campfires."
                : "Browse upcoming small-group trips reviewed and hosted by local explorers."}
            </p>

            <div className="mt-8 inline-flex rounded-full border border-white/15 bg-white/5 p-1">
              <Link
                href="/events"
                className={`font-display rounded-full px-6 py-2 text-sm font-bold transition ${
                  !isPast ? "bg-ember text-white shadow-glow" : "text-mist/75 hover:text-white"
                }`}
              >
                Upcoming
              </Link>
              <Link
                href="/events?tab=past"
                className={`font-display rounded-full px-6 py-2 text-sm font-bold transition ${
                  isPast ? "bg-ember text-white shadow-glow" : "text-mist/75 hover:text-white"
                }`}
              >
                Past
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="wrap !pt-0">
        <EventSearch
          tab={tab}
          q={q}
          category={category}
          categories={categories}
          totalCount={list.length}
        />

        {list.length ? (
          <StaggerGrid
            key={`${isPast ? "past" : "upcoming"}-${category}-${q}`}
            immediate
            className="grid gap-8 md:grid-cols-2"
          >
            {list.map((e) => (
              <StaggerItem key={e.id}>
                <EventCard e={e} past={isPast} confirmedCount={counts[e.id] || 0} />
              </StaggerItem>
            ))}
          </StaggerGrid>
        ) : (
          <Reveal key={`empty-${isPast ? "past" : "upcoming"}-${category}-${q}`} immediate>
            <div className="card p-12 text-center">
              <h3>No experiences match</h3>
              <p className="mt-2 text-ink/75">Try a different keyword or clear the category filter.</p>
              {(q || category) && (
                <Link className="btn-outline mt-6" href={isPast ? "/events?tab=past" : "/events"}>
                  Show all {isPast ? "past" : "upcoming"} experiences
                </Link>
              )}
            </div>
          </Reveal>
        )}
      </section>
    </main>
  );
}
