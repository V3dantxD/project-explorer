import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getChallengeId, getUser, maskEmail } from "@/lib/auth";
import { today } from "@/lib/events";
import { envVar } from "@/lib/env";
import { getEmailProviderStatus } from "@/lib/mail";
import { cancelOtp, login, logout, manageHost, moderate, resendOtp, sendTestEmail, verifyOtp } from "../actions";
import EventForm from "@/components/EventForm";

const badgeStyle: Record<string, string> = {
  APPROVED: "bg-emerald-100 text-emerald-900",
  PENDING: "bg-amber-100 text-amber-900",
  REJECTED: "bg-red-100 text-red-900",
  COMPLETED: "bg-slate-200 text-slate-800",
  CANCELLED: "bg-neutral-200 text-neutral-700",
  DRAFT: "bg-sand text-ink/80",
};

export default async function SuperAdmin({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; error?: string; notice?: string; status?: string; step?: string }>;
}) {
  const { edit, error, notice, status, step } = await searchParams;
  const user = await getUser();

  const emailStatus = getEmailProviderStatus();
  const require2fa = envVar("ADMIN_2FA_ENABLED") === "true" && emailStatus.configured;

  if (!user) {
    const challengeId = require2fa ? await getChallengeId() : null;
    const challenge = challengeId
      ? await db.otpChallenge.findUnique({ where: { id: challengeId } }).catch(() => null)
      : null;
    const activeChallenge = challenge && challenge.expiresAt.getTime() > Date.now() ? challenge : null;

    if (activeChallenge || (step === "otp" && activeChallenge)) {
      return (
        <main className="wrap">
          <div className="card mx-auto max-w-md p-8 md:p-10">
            <span className="eyebrow">Two-Factor Authentication</span>
            <h2 className="mt-2 mb-3">Enter OTP</h2>
            <p className="mb-6 text-base text-ink/75">
              Enter the 6-digit verification code sent to{" "}
              <span className="font-semibold text-ink">{maskEmail(activeChallenge!.email)}</span>. It expires in 10 minutes.
            </p>
            {notice && (
              <p role="status" className="mb-4 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                {notice}
              </p>
            )}
            {error && (
              <p role="alert" className="mb-4 rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
                {error}
              </p>
            )}
            <form action={verifyOtp} className="space-y-4">
              <label className="font-display block text-sm font-semibold">
                6-digit verification code
                <input
                  name="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  placeholder="000000"
                  required
                  className="text-center text-2xl font-bold tracking-[0.35em]"
                />
              </label>
              <button className="btn w-full">Verify &amp; sign in</button>
            </form>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-4 text-sm">
              <form action={resendOtp}>
                <button className="font-display font-semibold text-ink underline hover:text-ember">Resend code</button>
              </form>
              <form action={cancelOtp}>
                <button className="font-display text-ink/70 underline hover:text-ink">Use different account</button>
              </form>
            </div>
          </div>
        </main>
      );
    }

    return (
      <main className="wrap">
        <div className="card mx-auto max-w-md p-8 md:p-10">
          <span className="eyebrow">Restricted Access</span>
          <h2 className="mt-2 mb-3">Super Admin</h2>
          <p className="mb-6 text-base text-ink/75">
            {require2fa
              ? "Sign in with your password, then confirm the one-time code sent to your email."
              : "Sign in to manage events, bookings, content, and host access."}
          </p>
          {notice && (
            <p role="status" className="mb-4 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="mb-4 rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
              {error}
            </p>
          )}
          <form action={login} className="space-y-4">
            <label className="font-display block text-sm font-semibold">
              Email
              <input name="email" type="email" required />
            </label>
            <label className="font-display block text-sm font-semibold">
              Password
              <input name="password" type="password" required />
            </label>
            <button className="btn w-full">{require2fa ? "Continue to OTP" : "Sign in"}</button>
          </form>
        </div>
      </main>
    );
  }

  if (user.role !== "SUPER_ADMIN") redirect("/dashboard");

  const [all, hosts] = await Promise.all([
    db.event.findMany({ include: { host: { select: { email: true } } }, orderBy: { createdAt: "desc" } }),
    db.user.findMany({ where: { role: "EVENT_HOST" }, orderBy: { email: "asc" }, select: { id: true, email: true, _count: { select: { events: true } } } }),
  ]);

  const stats = [
    ["Total events", all.length],
    ["Upcoming", all.filter((e) => e.status === "APPROVED" && e.endDate >= today()).length],
    ["Past", all.filter((e) => e.status === "COMPLETED").length],
    ["Pending", all.filter((e) => e.status === "PENDING").length],
  ];

  return (
    <main className="wrap">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="eyebrow">Control Center</span>
          <h2 className="mt-1 !mb-0">Super Admin</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link className="btn" href="/super-admin/bookings">Booking &amp; waitlist management</Link>
          <Link className="btn-outline" href="/admin/content">Partners, reviews & content</Link>
          <form action={logout}>
            <button className="btn-outline">Sign out</button>
          </form>
        </div>
      </div>

      {notice && (
        <p role="status" className="mb-6 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-6 rounded-xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
          {error}
        </p>
      )}

      <div className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
        <div>
          <span className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">2FA &amp; Notification Email</span>
          <p className="mt-1">
            2FA: <strong className={require2fa ? "text-emerald-800" : "text-ink"}>{require2fa ? "Enabled" : "Bypassed"}</strong> ·{" "}
            Recipient: <strong>{user.email}</strong> · Provider:{" "}
            <span className={emailStatus.configured ? "font-semibold text-emerald-800" : "font-semibold text-ember"}>
              {emailStatus.label}
            </span>
          </p>
        </div>
        <form action={sendTestEmail}>
          <button className="btn-outline !py-2 !text-xs">Send test email</button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-ink p-6 text-mist shadow-card">
            <h3 className="text-3xl text-white">{v}</h3>
            <p className="font-display mt-1 text-xs font-semibold uppercase tracking-wider text-mist/70">{k}</p>
          </div>
        ))}
      </div>

      <div className="my-8 flex flex-wrap gap-2">
        {["", "PENDING", "APPROVED", "REJECTED", "COMPLETED", "CANCELLED", "DRAFT"].map((s) => (
          <Link
            key={s}
            className={`font-display rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
              (status || "") === s ? "bg-ink text-mist" : "border border-ink/15 bg-cream text-ink/75 hover:border-ink"
            }`}
            href={`/super-admin?status=${s}`}
          >
            {s.toLowerCase() || "all"}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
            <tr>
              <th className="p-4">Event</th>
              <th className="p-4">Host</th>
              <th className="p-4">Date</th>
              <th className="p-4">Register by</th>
              <th className="p-4">Status</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {all
              .filter((e) => !status || e.status === status)
              .map((e) => (
                <tr key={e.id} className="border-t border-ink/10">
                  <td className="p-4 font-semibold">{e.title}</td>
                  <td className="p-4 text-ink/75">{e.host.email}</td>
                  <td className="p-4">{e.startDate}</td>
                  <td className="p-4">{e.registrationEnd.toISOString().slice(0, 10)}</td>
                  <td className="p-4">
                    <span className={`font-display inline-block rounded-full px-3 py-1 text-xs font-bold uppercase ${badgeStyle[e.status] || "bg-sand"}`}>
                      {e.status.toLowerCase()}
                    </span>
                  </td>
                  <td className="p-4">
                    <form action={moderate} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <Link className="underline hover:text-ember" href={`/super-admin/bookings?eventId=${e.id}`}>Bookings</Link>
                      <Link className="underline hover:text-ember" href={`/super-admin?edit=${e.id}`}>View / edit</Link>
                      {e.status === "PENDING" && (
                        <>
                          <button className="font-semibold text-emerald-700 underline" name="intent" value="approve">Approve</button>
                          <input name="reason" placeholder="Reason" className="!mt-0 !w-28 !rounded-lg !px-2.5 !py-1 !text-xs" />
                          <button className="underline" name="intent" value="reject">Reject</button>
                        </>
                      )}
                      {e.status === "APPROVED" && <button className="underline" name="intent" value="cancel">Cancel</button>}
                      <button name="intent" value="delete" className="text-ember underline">Delete</button>
                    </form>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <h3 className="mt-14 mb-5">{edit ? "Edit event (saving publishes it)" : "Add an event or past experience"}</h3>
      <EventForm admin e={all.find((e) => e.id === edit)} />

      <section className="card mt-14 p-6 md:p-8">
        <span className="eyebrow">Access Control</span>
        <h3 className="mt-2">Host access</h3>
        <p className="mt-2 mb-6 text-ink/75">Grant or revoke event host access. Hosts can sign in at /super-admin.</p>
        <form action={manageHost} className="mb-8 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="intent" value="create" />
          <label className="font-display text-sm font-semibold">Host email<input name="email" type="email" required /></label>
          <label className="font-display text-sm font-semibold">Temporary password (8+ chars)<input name="password" type="password" minLength={8} required /></label>
          <button className="btn">Grant access</button>
        </form>
        {hosts.length ? (
          <ul className="space-y-3">
            {hosts.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-4 border-t border-ink/10 pt-3">
                <span>{h.email} ({h._count.events} event{h._count.events === 1 ? "" : "s"})</span>
                <form action={manageHost}>
                  <input type="hidden" name="intent" value="revoke" />
                  <input type="hidden" name="id" value={h.id} />
                  <button className="text-ember underline">Revoke access</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink/65">No host accounts granted yet.</p>
        )}
      </section>
    </main>
  );
}
