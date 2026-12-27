import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logout } from "../actions";
import EventForm from "@/components/EventForm";

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; error?: string }>;
}) {
  const user = await requireUser();
  const { edit, error } = await searchParams;
  const events = await db.event.findMany({ where: { hostId: user.id }, orderBy: { createdAt: "desc" } });

  return (
    <main className="wrap">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="eyebrow">Host Console</span>
          <h2 className="mt-1 !mb-0">Your events</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link className="btn" href="/dashboard/bookings">View bookings &amp; waitlist</Link>
          <form action={logout}>
            <button className="btn-outline">Sign out</button>
          </form>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-6 rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
          {error}
        </p>
      )}

      <div className="space-y-3">
        {events.map((e) => (
          <div key={e.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="font-display font-bold">{e.title}</p>
              <p className="text-sm text-ink/70">
                Status: {e.status.toLowerCase()} {e.rejectionReason ? `· ${e.rejectionReason}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link className="btn-outline" href={`/dashboard/bookings?eventId=${e.id}`}>Bookings</Link>
              <Link className="btn-outline" href={`/dashboard?edit=${e.id}`}>Edit</Link>
            </div>
          </div>
        ))}
      </div>

      <h3 className="mt-12 mb-5">{edit ? "Edit event" : "Create event"}</h3>
      <EventForm e={events.find((e) => e.id === edit)} />
    </main>
  );
}
