import { content } from "@/lib/content";
import { appTimeZone } from "@/lib/env";
import { Reveal, StaggerGrid, StaggerItem } from "@/components/Motion";

export default async function ContactPage() {
  const c = await content();
  const igUrl = c.instagram.startsWith("https://")
    ? c.instagram
    : c.instagram
      ? `https://instagram.com/${c.instagram.replace(/^@/, "")}`
      : "";
  const igLabel = c.instagram.startsWith("https://")
    ? c.instagram.replace(/^https?:\/\/(www\.)?/, "")
    : c.instagram;

  const cards = [
    {
      label: "Email",
      value: c.email,
      href: `mailto:${c.email}`,
      hint: "For trip inquiries, bookings, and collaborations",
      external: false,
    },
    ...(c.phone
      ? [
          {
            label: "Phone",
            value: c.phone,
            href: `tel:${c.phone.replace(/\s+/g, "")}`,
            hint: "Direct line during support hours",
            external: false,
          },
        ]
      : []),
    ...(c.address
      ? [
          {
            label: "Location",
            value: c.address,
            href: "",
            hint: "Basecamp & regional operations",
            external: false,
          },
        ]
      : []),
    ...(igUrl
      ? [
          {
            label: "Instagram",
            value: igLabel,
            href: igUrl,
            hint: "Trail dispatches and upcoming announcements",
            external: true,
          },
        ]
      : []),
  ];

  return (
    <main>
      <section className="bg-ink text-mist">
        <div className="wrap !py-16">
          <Reveal>
            <span className="eyebrow">Get In Touch</span>
            <h2 className="mt-3 !mb-4 text-white">Contact us</h2>
            <p className="max-w-xl text-lg text-mist/75">
              Have a question about an upcoming expedition, partnership, or group booking? Reach out to our team directly.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="wrap">
        <StaggerGrid className="grid gap-6 md:grid-cols-2">
          {cards.map((item) => (
            <StaggerItem key={item.label}>
              <div className="card flex h-full flex-col justify-between p-8 hover:-translate-y-1 hover:shadow-soft">
                <div>
                  <span className="eyebrow">{item.label}</span>
                  <h3 className="mt-3 break-all">
                    {item.href ? (
                      <a
                        className="underline decoration-ember/40 underline-offset-4 transition hover:text-ember"
                        href={item.href}
                        target={item.external ? "_blank" : undefined}
                        rel={item.external ? "noreferrer" : undefined}
                      >
                        {item.value}
                      </a>
                    ) : (
                      item.value
                    )}
                  </h3>
                </div>
                <p className="mt-4 text-sm text-ink/65">{item.hint}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGrid>

        <Reveal delay={0.1}>
          <div className="card mt-8 flex flex-wrap items-center justify-between gap-4 p-7">
            <div>
              <span className="eyebrow">Support Hours</span>
              <p className="mt-2 font-medium">
                Mon – Sat, 10:00 AM – 6:00 PM ({appTimeZone()})
              </p>
            </div>
            <span className="font-display rounded-full border border-ink/15 bg-mist px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink/75">
              Typically replies within 24h
            </span>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
