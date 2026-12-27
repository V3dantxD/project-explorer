import Link from "next/link";
import type { PublicBookingAvailability } from "@/lib/bookings";

export default function Book({
  slug,
  availability,
  feeAmount = 0,
  maxParticipants = 20,
  label,
}: {
  slug: string;
  availability: PublicBookingAvailability;
  feeAmount?: number;
  maxParticipants?: number;
  label?: string;
}) {
  const statusStyles: Record<PublicBookingAvailability["code"], string> = {
    OPEN: "border-emerald-700/20 bg-emerald-50 text-emerald-900",
    REGISTRATION_NOT_OPEN: "border-amber-700/20 bg-amber-50 text-amber-900",
    REGISTRATION_CLOSED: "border-ink/15 bg-sand/70 text-ink/75",
    EVENT_FULL: "border-ember/30 bg-ember/10 text-ember",
    BOOKING_DISABLED: "border-ink/15 bg-sand/70 text-ink/75",
  };

  return (
    <div className="space-y-3">
      <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${statusStyles[availability.code]}`}>
        <div className="font-display flex items-center justify-between gap-2 font-bold uppercase tracking-wider">
          <span>{availability.label}</span>
          <span>
            {availability.confirmedCount}/{maxParticipants} filled
          </span>
        </div>
        <p className="mt-1 text-xs opacity-85">
          {feeAmount > 0 ? `Fee: INR ${feeAmount.toLocaleString("en-IN")}` : "Free participation"}
          {availability.canRegister ? " · Waitlist selection applies" : ""}
        </p>
      </div>

      {availability.canRegister ? (
        <Link href={`/events/${slug}/register`} className="btn w-full">
          {label || "Join Waitlist / Register"} →
        </Link>
      ) : (
        <button className="btn w-full" disabled>
          {availability.label}
        </button>
      )}

      <p className="text-center text-xs text-ink/65">
        Already registered?{" "}
        <Link href="/registrations/status" className="font-display font-semibold text-ink underline hover:text-ember">
          Check registration status
        </Link>
      </p>
    </div>
  );
}
