import Link from "next/link";
import { content } from "@/lib/content";
import { Reveal, StaggerGrid, StaggerItem } from "@/components/Motion";

export default async function AboutPage() {
  const c = await content();
  return (
    <main>
      <section className="relative overflow-hidden bg-ember text-white">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/15 blur-3xl" />
        <div className="wrap relative">
          <Reveal>
            <span className="font-display inline-block text-xs font-bold uppercase tracking-[0.22em] text-white/80">
              Our Story
            </span>
            <h2 className="mt-3 text-white">About us</h2>
            <p className="max-w-3xl text-2xl leading-relaxed text-white/95 md:text-3xl">{c.about}</p>
          </Reveal>
        </div>
      </section>

      <section className="wrap">
        <Reveal>
          <div className="grid gap-10 border-b border-ink/10 pb-14 md:grid-cols-12 md:items-center">
            <div className="md:col-span-7">
              <span className="eyebrow">Curation Ethos</span>
              <h3 className="mt-2 text-3xl md:text-4xl">How we curate experiences</h3>
              <p className="mt-4 text-lg leading-relaxed text-ink/80">{c.intro}</p>
            </div>
            <div className="flex md:col-span-5 md:justify-end">
              <Link className="btn group" href="/events">
                Explore experiences
                <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </Link>
            </div>
          </div>
        </Reveal>

        <StaggerGrid className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            ["Small-group intimacy", "Every departure keeps group sizes compact so trails feel peaceful and personal."],
            ["Local stewardship", "We collaborate with regional guides and leave every ridge and coastline cleaner than we found it."],
            ["Host-vetted safety", "Each listing is reviewed for route readiness, realistic pacing, and emergency preparedness."],
          ].map(([title, desc]) => (
            <StaggerItem key={title}>
              <div className="card h-full p-7 hover:-translate-y-1 hover:shadow-soft">
                <h3>{title}</h3>
                <p className="mt-2.5 text-base leading-relaxed text-ink/75">{desc}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </section>
    </main>
  );
}
