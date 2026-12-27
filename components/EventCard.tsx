import Link from "next/link";
import { computeBookingAvailability } from "@/lib/bookings";
import { appTimeZone } from "@/lib/env";

export default function EventCard({
  e,
  past,
  confirmedCount = 0,
}: {
  e: any;
  past?: boolean;
  confirmedCount?: number;
}) {
  const avail = computeBookingAvailability(
    {
      status: e.status,
      endDate: e.endDate,
      registrationStart: e.registrationStart,
      registrationEnd: e.registrationEnd,
      bookingEnabled: e.bookingEnabled ?? true,
      waitlistEnabled: e.waitlistEnabled ?? true,
      bookingStatus: e.bookingStatus ?? "OPEN",
      maxParticipants: e.maxParticipants ?? 20,
    },
    confirmedCount,
  );
  const open = avail.canRegister;
  const regDate = e.registrationEnd.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: appTimeZone(),
  });

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl border transition duration-500 hover:-translate-y-1.5 ${
        past
          ? "border-white/10 bg-forest/90 text-mist hover:border-white/25 hover:shadow-2xl"
          : "border-ink/10 bg-cream text-ink shadow-card hover:border-ink/20 hover:shadow-soft"
      }`}
    >
      <Link href={`/events/${e.slug}`} className="relative block aspect-[16/10] overflow-hidden">
        <img
          src={e.coverImage}
          alt={e.title}
          loading="lazy"
          className={`h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105 ${
            past ? "grayscale-[45%] group-hover:grayscale-0" : ""
          }`}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/65 via-transparent to-transparent" />

        <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-display rounded-full bg-ink/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-mist backdrop-blur-md">
            {e.category}
          </span>
          {past ? (
            <span className="font-display rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
              Completed
            </span>
          ) : (
            <span
              className={`font-display inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur-md ${
                open ? "bg-emerald-950/85 text-emerald-200" : "bg-ink/80 text-mist/90"
              }`}
            >
              {open && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />}
              {open ? "Open" : avail.label}
            </span>
          )}
        </div>

        <div className="font-display absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs font-medium text-white/90">
          <span>{e.location}</span>
          <span>{e.startDate}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-6">
        <div>
          <h3 className="transition-colors duration-300 group-hover:text-ember">{e.title}</h3>
          <p className={`mt-2.5 line-clamp-2 text-base leading-relaxed ${past ? "text-mist/75" : "text-ink/75"}`}>
            {e.shortDescription}
          </p>
        </div>

        <div className={`mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4 ${past ? "border-white/10" : "border-ink/10"}`}>
          {!past ? (
            <span className="font-display text-xs font-medium text-ink/65">
              Register by {regDate}
              {(e.feeAmount ?? 0) > 0 ? ` · INR ${Number(e.feeAmount).toLocaleString("en-IN")}` : ""}
            </span>
          ) : (
            <span className="font-display text-xs font-medium text-mist/60">Field archive</span>
          )}
          <Link
            href={`/events/${e.slug}`}
            className={`font-display inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition duration-300 ${
              past
                ? "border border-white/20 bg-white/10 text-white hover:bg-white hover:text-ink"
                : open
                  ? "bg-ember text-white shadow-glow hover:bg-emberLight"
                  : "border border-ink/20 bg-white text-ink hover:border-ink"
            }`}
          >
            {past ? "View experience" : open ? e.ctaLabel || "Book experience" : avail.label}
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
