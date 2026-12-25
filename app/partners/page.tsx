import { db } from "@/lib/db";
import { defaultPartners } from "@/lib/content";
import { Reveal, StaggerGrid, StaggerItem } from "@/components/Motion";

export default async function PartnersPage() {
  const rows = await db.partner.findMany({ orderBy: { order: "asc" } }).catch((err) => {
    console.error("Failed to fetch partners:", err);
    return [];
  });
  const onlyPlaceholder = rows.length === 1 && rows[0].name === "Sample partner" && !rows[0].logo;
  const partners = rows.length && !onlyPlaceholder
    ? rows
    : defaultPartners.map((p, i) => ({ id: `default-${i}`, ...p }));

  return (
    <main>
      <section className="bg-ink text-mist">
        <div className="wrap !py-16">
          <Reveal>
            <span className="eyebrow">Partner Collective</span>
            <h2 className="mt-3 !mb-4 text-white">Partners</h2>
            <p className="max-w-xl text-lg text-mist/75">
              Outdoor outfitters, gear makers, and local stewards who help equip every Project Explorer journey.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="wrap">
        <StaggerGrid className="grid gap-8 md:grid-cols-2">
          {partners.map((x) => (
            <StaggerItem key={x.id}>
              <a
                href={x.url}
                target="_blank"
                rel="noreferrer"
                className="card group flex h-full flex-col justify-between p-8 hover:-translate-y-1.5 hover:border-ink/25 hover:shadow-soft"
              >
                <div>
                  {x.logo && (
                    <div className="mb-6 inline-flex rounded-xl border border-ink/10 bg-white px-5 py-3.5 shadow-sm">
                      <img src={x.logo} alt={x.name} className="h-11 max-w-[220px] object-contain" />
                    </div>
                  )}
                  <h3 className="transition-colors duration-300 group-hover:text-ember">{x.name}</h3>
                  <p className="mt-2.5 leading-relaxed text-ink/75">{x.about}</p>
                </div>
                <span className="font-display mt-6 inline-flex items-center gap-2 text-sm font-bold text-ember">
                  Visit partner
                  <span className="transition-transform duration-300 group-hover:translate-x-1">↗</span>
                </span>
              </a>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </section>
    </main>
  );
}
