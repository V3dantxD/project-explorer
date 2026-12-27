"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  approvePaymentAction,
  reinstateRegistrationAction,
  rejectPaymentAction,
  resendParticipantNotificationAction,
  runExpirationSweepAction,
  runSelectionAction,
} from "@/app/admin-booking-actions";
import type { ActionState } from "@/app/booking-actions";
import type {
  SerializedAudit,
  SerializedBatch,
  SerializedRegistration,
  SerializedSubmission,
} from "@/lib/booking-queries";

type EventOption = {
  id: string;
  slug: string;
  title: string;
  startDate: string;
  status: string;
  bookingEnabled: boolean;
  bookingStatus: string;
  maxParticipants: number;
  selectionCount: number;
  confirmationDeadlineHours: number;
  feeAmount: number;
  hostCanSelect: boolean;
};

type Metrics = {
  totalWaitlist: number;
  totalSelected: number;
  awaitingConfirmation: number;
  confirmedParticipants: number;
  paymentPending: number;
  paymentVerificationPending: number;
  paymentApproved: number;
  paymentRejected: number;
  availableSeats: number;
  openForSelection: number;
  expiredSelections: number;
};

const TABS = [
  ["overview", "Overview"],
  ["waitlist", "Waitlist"],
  ["rounds", "Selection Rounds"],
  ["selected", "Selected Participants"],
  ["payments", "Payment Verification"],
  ["confirmed", "Confirmed Participants"],
  ["expired", "Expired / Rejected"],
] as const;

type TabKey = (typeof TABS)[number][0];

const regBadge: Record<string, string> = {
  WAITLISTED: "bg-sand text-ink/85",
  SELECTED: "bg-amber-100 text-amber-900",
  FORM_SUBMITTED: "bg-sky-100 text-sky-900",
  PAYMENT_REVIEW: "bg-purple-100 text-purple-900",
  CONFIRMED: "bg-emerald-100 text-emerald-900",
  EXPIRED: "bg-neutral-200 text-neutral-700",
  REJECTED: "bg-red-100 text-red-900",
};

const payBadge: Record<string, string> = {
  PENDING: "bg-sand text-ink/80",
  PENDING_VERIFICATION: "bg-purple-100 text-purple-900",
  APPROVED: "bg-emerald-100 text-emerald-900",
  REJECTED: "bg-red-100 text-red-900",
};

const initAction: ActionState = {};
const PAGE_SIZE = 10;

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export default function BookingManagementClient({
  isSuperAdmin,
  backHref,
  basePath,
  events,
  selectedEvent,
  metrics,
  registrations,
  batches,
  submissions,
  auditLogs,
}: {
  isSuperAdmin: boolean;
  backHref: string;
  basePath: string;
  events: EventOption[];
  selectedEvent: EventOption | null;
  metrics: Metrics | null;
  registrations: SerializedRegistration[];
  batches: SerializedBatch[];
  submissions: SerializedSubmission[];
  auditLogs: SerializedAudit[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");
  const [expFilter, setExpFilter] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name">("newest");
  const [page, setPage] = useState(1);
  const [paymentFilter, setPaymentFilter] = useState<"PENDING_VERIFICATION" | "ALL">("PENDING_VERIFICATION");

  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [selectionModal, setSelectionModal] = useState<"RANDOM" | "REPLACEMENT" | null>(null);
  const [selectionQty, setSelectionQty] = useState(selectedEvent?.selectionCount || 5);
  const [manualCandidate, setManualCandidate] = useState<SerializedRegistration | null>(null);
  const [approveTarget, setApproveTarget] = useState<SerializedSubmission | null>(null);
  const [rejectTarget, setRejectTarget] = useState<SerializedSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [reinstateTarget, setReinstateTarget] = useState<SerializedRegistration | null>(null);
  const [proofViewer, setProofViewer] = useState<SerializedSubmission | null>(null);
  const [zoom, setZoom] = useState(1);

  const [selState, selAction, selPending] = useActionState(runSelectionAction, initAction);
  const [appState, appAction, appPending] = useActionState(approvePaymentAction, initAction);
  const [rejState, rejAction, rejPending] = useActionState(rejectPaymentAction, initAction);
  const [reinState, reinAction, reinPending] = useActionState(reinstateRegistrationAction, initAction);
  const [notState, notAction, notPending] = useActionState(resendParticipantNotificationAction, initAction);
  const [expState, expAction, expPending] = useActionState(runExpirationSweepAction, initAction);

  useEffect(() => {
    setSelectionQty(Math.max(1, Math.min(selectedEvent?.selectionCount || 5, metrics?.openForSelection || 1)));
    setPage(1);
  }, [selectedEvent?.id, selectedEvent?.selectionCount, metrics?.openForSelection]);

  useEffect(() => {
    for (const s of [selState, appState, rejState, reinState, notState, expState]) {
      if (s.message) {
        setToast({ kind: "ok", text: s.message });
        setSelectionModal(null);
        setManualCandidate(null);
        setApproveTarget(null);
        setRejectTarget(null);
        setRejectReason("");
        setReinstateTarget(null);
        router.refresh();
      } else if (s.error) {
        setToast({ kind: "error", text: s.error });
      }
    }
  }, [selState, appState, rejState, reinState, notState, expState, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(t);
  }, [toast]);

  const canSelect = isSuperAdmin || Boolean(selectedEvent?.hostCanSelect);

  const experienceLevels = useMemo(
    () => [...new Set(registrations.filter((r) => r.status === "WAITLISTED").map((r) => r.ridingExperience))],
    [registrations],
  );

  const waitlistedFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = registrations
      .filter((r) => r.status === "WAITLISTED")
      .filter((r) => (!expFilter || r.ridingExperience === expFilter))
      .filter(
        (r) =>
          !q ||
          `${r.registrationId} ${r.fullName} ${r.email} ${r.phone} ${r.instagram} ${r.city} ${r.bikeModel}`
            .toLowerCase()
            .includes(q),
      );

    list.sort((a, b) => {
      if (sortBy === "name") return a.fullName.localeCompare(b.fullName);
      if (sortBy === "oldest") return a.registeredAt.localeCompare(b.registeredAt);
      return b.registeredAt.localeCompare(a.registeredAt);
    });
    return list;
  }, [registrations, search, expFilter, sortBy]);

  const totalWaitlistPages = Math.max(1, Math.ceil(waitlistedFiltered.length / PAGE_SIZE));
  const waitlistedPage = waitlistedFiltered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const selectedActive = useMemo(
    () => registrations.filter((r) => ["SELECTED", "FORM_SUBMITTED"].includes(r.status)),
    [registrations],
  );
  const confirmedList = useMemo(
    () =>
      registrations
        .filter((r) => r.status === "CONFIRMED")
        .sort((a, b) => (a.seatNumber ?? 9999) - (b.seatNumber ?? 9999)),
    [registrations],
  );
  const expiredOrRejected = useMemo(
    () => registrations.filter((r) => ["EXPIRED", "REJECTED"].includes(r.status)),
    [registrations],
  );
  const filteredSubmissions = useMemo(
    () =>
      paymentFilter === "PENDING_VERIFICATION"
        ? submissions.filter((s) => s.status === "PENDING_VERIFICATION")
        : submissions,
    [submissions, paymentFilter],
  );

  if (!selectedEvent || !metrics) {
    return (
      <main className="wrap">
        <p className="mb-6">
          <Link className="btn-outline" href={backHref}>
            ← Back
          </Link>
        </p>
        <div className="card p-10 text-center">
          <h2>No events found</h2>
          <p className="mt-2 text-ink/75">Create an event first to manage waitlist registrations and payments.</p>
        </div>
      </main>
    );
  }

  const metricCards: Array<[string, number, string]> = [
    ["Waitlist Pool", metrics.totalWaitlist, "Eligible for draw"],
    ["Total Selected", metrics.totalSelected, "Active + confirmed"],
    ["Awaiting Confirmation", metrics.awaitingConfirmation, "Form or payment pending"],
    ["Confirmed Seats", metrics.confirmedParticipants, `Of ${selectedEvent.maxParticipants} max`],
    ["Payment Pending", metrics.paymentPending, "Not uploaded yet"],
    ["Verification Pending", metrics.paymentVerificationPending, "Needs admin review"],
    ["Payment Approved", metrics.paymentApproved, "Verified receipts"],
    ["Payment Rejected", metrics.paymentRejected, "Rejected submissions"],
    ["Available Seats", metrics.availableSeats, `${metrics.openForSelection} open for selection`],
    ["Expired Selections", metrics.expiredSelections, "Missed deadline"],
  ];

  const fillPercent = Math.min(100, Math.round((metrics.confirmedParticipants / Math.max(1, selectedEvent.maxParticipants)) * 100));

  return (
    <main className="wrap">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            role="status"
            className={`fixed right-5 top-24 z-50 flex max-w-md items-center gap-3 rounded-2xl border px-5 py-3.5 text-sm font-medium shadow-soft ${
              toast.kind === "ok"
                ? "border-emerald-700/25 bg-emerald-50 text-emerald-950"
                : "border-ember/35 bg-white text-ember"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-2 text-xs font-bold opacity-60 hover:opacity-100"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href={backHref} className="font-display mb-2 inline-block text-xs font-bold uppercase tracking-widest text-ink/60 hover:text-ember">
            ← Back to {isSuperAdmin ? "Super Admin" : "Host Dashboard"}
          </Link>
          <h2 className="!mb-0">Booking &amp; Waitlist Management</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">
            Select Event
            <select
              aria-label="Select event"
              value={selectedEvent.id}
              onChange={(e) => router.push(`${basePath}?eventId=${e.target.value}`)}
              className="!mt-1 min-w-[240px]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.startDate})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Prominent action bar */}
      <div className="card mb-8 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="text-sm">
          <p className="font-display font-bold text-ink">
            {selectedEvent.title}{" "}
            <span className="ml-2 rounded-full bg-sand px-2.5 py-0.5 text-xs uppercase">{selectedEvent.bookingStatus}</span>
          </p>
          <p className="mt-1 text-ink/70">
            Fee: {selectedEvent.feeAmount > 0 ? `INR ${selectedEvent.feeAmount.toLocaleString("en-IN")}` : "Free"} ·
            Deadline: {selectedEvent.confirmationDeadlineHours}h · Eligible waitlist:{" "}
            <strong>{metrics.totalWaitlist}</strong> · Open to select: <strong>{metrics.openForSelection}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {canSelect && (
            <>
              <button
                type="button"
                disabled={metrics.openForSelection === 0 || metrics.totalWaitlist === 0}
                onClick={() => {
                  setSelectionQty(Math.max(1, Math.min(selectedEvent.selectionCount, metrics.openForSelection, metrics.totalWaitlist)));
                  setSelectionModal("RANDOM");
                }}
                className="btn !py-2.5"
              >
                Select Participants
              </button>
              <button
                type="button"
                disabled={metrics.openForSelection === 0 || metrics.totalWaitlist === 0}
                onClick={() => {
                  setSelectionQty(Math.max(1, Math.min(metrics.openForSelection, metrics.totalWaitlist)));
                  setSelectionModal("REPLACEMENT");
                }}
                className="btn-outline !py-2.5"
              >
                Select Replacement Participants
              </button>
            </>
          )}
          <form action={expAction}>
            <input type="hidden" name="eventId" value={selectedEvent.id} />
            <button type="submit" disabled={expPending} className="btn-outline !py-2.5">
              {expPending ? "Checking..." : "Expire Overdue"}
            </button>
          </form>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-8 flex flex-wrap gap-2">
        {TABS.map(([key, label]) => {
          const badgeCount =
            key === "waitlist"
              ? metrics.totalWaitlist
              : key === "payments"
                ? metrics.paymentVerificationPending
                : key === "confirmed"
                  ? metrics.confirmedParticipants
                  : key === "selected"
                    ? metrics.awaitingConfirmation
                    : key === "expired"
                      ? metrics.expiredSelections
                      : null;

          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`font-display inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                tab === key
                  ? "bg-ink text-mist shadow-sm"
                  : "border border-ink/15 bg-cream text-ink/75 hover:border-ink"
              }`}
            >
              <span>{label}</span>
              {badgeCount !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    tab === key ? "bg-ember text-white" : "bg-sand text-ink"
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            {metricCards.map(([label, val, sub]) => (
              <div key={label} className="card p-5">
                <p className="font-display text-xs font-bold uppercase tracking-wider text-ink/60">{label}</p>
                <p className="font-display mt-2 text-3xl font-extrabold text-ink">{val}</p>
                <p className="mt-1 text-xs text-ink/65">{sub}</p>
              </div>
            ))}
          </div>

          <div className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-display font-bold">Confirmed Seat Capacity</span>
              <span className="font-display font-bold text-ember">
                {metrics.confirmedParticipants} / {selectedEvent.maxParticipants} ({fillPercent}%)
              </span>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-sand">
              <div className="h-full rounded-full bg-ember transition-all duration-500" style={{ width: `${fillPercent}%` }} />
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-ink/10 px-6 py-4">
              <h3 className="text-lg">Recent Activity &amp; Audit Log</h3>
            </div>
            {auditLogs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                    <tr>
                      <th className="p-4">Action</th>
                      <th className="p-4">Actor</th>
                      <th className="p-4">Details</th>
                      <th className="p-4">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.slice(0, 15).map((log) => (
                      <tr key={log.id} className="border-t border-ink/10">
                        <td className="p-4 font-display text-xs font-bold uppercase">{log.action.replace(/_/g, " ")}</td>
                        <td className="p-4 text-ink/75">{log.actorEmail}</td>
                        <td className="p-4">{log.details}</td>
                        <td className="p-4 text-xs text-ink/65">{fmtDate(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-6 text-sm text-ink/70">No booking activity recorded yet for this event.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: WAITLIST */}
      {tab === "waitlist" && (
        <div className="space-y-6">
          <div className="card grid gap-3 p-4 md:grid-cols-[1fr_220px_180px]">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, email, phone, Instagram, city, bike..."
              className="!mt-0"
            />
            <select
              value={expFilter}
              onChange={(e) => {
                setExpFilter(e.target.value);
                setPage(1);
              }}
              className="!mt-0"
            >
              <option value="">All experience levels</option>
              {experienceLevels.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="!mt-0"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>

          <div className="card overflow-x-auto">
            {waitlistedPage.length ? (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                  <tr>
                    <th className="p-4">Reg ID</th>
                    <th className="p-4">Participant</th>
                    <th className="p-4">Contact</th>
                    <th className="p-4">Instagram</th>
                    <th className="p-4">Rider Details</th>
                    <th className="p-4">Registered</th>
                    <th className="p-4">Status</th>
                    {canSelect && <th className="p-4">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {waitlistedPage.map((r) => (
                    <tr key={r.id} className="border-t border-ink/10">
                      <td className="p-4 font-mono text-xs font-bold">{r.registrationId}</td>
                      <td className="p-4 font-semibold">
                        {r.fullName}
                        <span className="block text-xs font-normal text-ink/65">
                          Age {r.age} · {r.city}
                        </span>
                      </td>
                      <td className="p-4 text-xs">
                        <div>{r.email}</div>
                        <div className="text-ink/70">{r.phone}</div>
                      </td>
                      <td className="p-4 text-xs">@{r.instagram}</td>
                      <td className="p-4 text-xs">
                        <div className="font-semibold">{r.bikeModel}</div>
                        <div className="text-ink/70">{r.ridingExperience}</div>
                      </td>
                      <td className="p-4 text-xs text-ink/70">{fmtDate(r.registeredAt)}</td>
                      <td className="p-4">
                        <span className={`font-display rounded-full px-3 py-1 text-xs font-bold ${regBadge[r.status]}`}>
                          {r.status}
                        </span>
                      </td>
                      {canSelect && (
                        <td className="p-4">
                          <button
                            type="button"
                            disabled={metrics.openForSelection === 0}
                            onClick={() => setManualCandidate(r)}
                            className="font-display text-xs font-bold text-ember underline disabled:opacity-40"
                          >
                            Select
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-8 text-center text-sm text-ink/70">No waitlisted registrations match your search.</p>
            )}
          </div>

          {totalWaitlistPages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink/70">
                Page {page} of {totalWaitlistPages} ({waitlistedFiltered.length} waitlisted)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="btn-outline !py-2 !text-xs disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalWaitlistPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-outline !py-2 !text-xs disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SELECTION ROUNDS */}
      {tab === "rounds" && (
        <div className="card overflow-x-auto">
          {batches.length ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                <tr>
                  <th className="p-4">Batch ID</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">Requested</th>
                  <th className="p-4">Selected</th>
                  <th className="p-4">Run By</th>
                  <th className="p-4">Note</th>
                  <th className="p-4">Date</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className="border-t border-ink/10">
                    <td className="p-4 font-mono text-xs">{b.id.slice(-8)}</td>
                    <td className="p-4 font-display text-xs font-bold uppercase">{b.selectionType}</td>
                    <td className="p-4">{b.selectionCount}</td>
                    <td className="p-4 font-bold">{b.selectedCount}</td>
                    <td className="p-4 text-ink/75">{b.createdByEmail}</td>
                    <td className="p-4 text-xs text-ink/70">{b.note}</td>
                    <td className="p-4 text-xs text-ink/70">{fmtDate(b.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-8 text-center text-sm text-ink/70">No selection rounds have been executed yet.</p>
          )}
        </div>
      )}

      {/* TAB 4: SELECTED PARTICIPANTS */}
      {tab === "selected" && (
        <div className="card overflow-x-auto">
          {selectedActive.length ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                <tr>
                  <th className="p-4">Reg ID</th>
                  <th className="p-4">Participant</th>
                  <th className="p-4">Stage</th>
                  <th className="p-4">Payment</th>
                  <th className="p-4">Selected At</th>
                  <th className="p-4">Deadline</th>
                  <th className="p-4">Notifications</th>
                </tr>
              </thead>
              <tbody>
                {selectedActive.map((r) => (
                  <tr key={r.id} className="border-t border-ink/10">
                    <td className="p-4 font-mono text-xs font-bold">{r.registrationId}</td>
                    <td className="p-4">
                      <div className="font-semibold">{r.legalName || r.fullName}</div>
                      <div className="text-xs text-ink/70">{r.email}</div>
                    </td>
                    <td className="p-4">
                      <span className={`font-display rounded-full px-3 py-1 text-xs font-bold ${regBadge[r.status]}`}>
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`font-display rounded-full px-3 py-1 text-xs font-bold ${payBadge[r.paymentStatus]}`}>
                        {r.paymentStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-4 text-xs">{fmtDate(r.selectedAt)}</td>
                    <td className="p-4 text-xs font-semibold text-ember">{fmtDate(r.confirmationDeadline)}</td>
                    <td className="p-4">
                      <form action={notAction} className="flex flex-wrap gap-2">
                        <input type="hidden" name="registrationDbId" value={r.id} />
                        <button
                          type="submit"
                          name="notifType"
                          value="DEADLINE_REMINDER"
                          disabled={notPending}
                          className="font-display text-xs font-bold text-ember underline"
                        >
                          Send Reminder
                        </button>
                        <button
                          type="submit"
                          name="notifType"
                          value="SELECTED"
                          disabled={notPending}
                          className="font-display text-xs text-ink/75 underline"
                        >
                          Resend Link
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-8 text-center text-sm text-ink/70">No participants are currently awaiting confirmation.</p>
          )}
        </div>
      )}

      {/* TAB 5: PAYMENT VERIFICATION */}
      {tab === "payments" && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPaymentFilter("PENDING_VERIFICATION")}
              className={`font-display rounded-full px-4 py-1.5 text-xs font-bold uppercase ${
                paymentFilter === "PENDING_VERIFICATION" ? "bg-ember text-white" : "border border-ink/15 bg-cream"
              }`}
            >
              Pending Review ({submissions.filter((s) => s.status === "PENDING_VERIFICATION").length})
            </button>
            <button
              type="button"
              onClick={() => setPaymentFilter("ALL")}
              className={`font-display rounded-full px-4 py-1.5 text-xs font-bold uppercase ${
                paymentFilter === "ALL" ? "bg-ember text-white" : "border border-ink/15 bg-cream"
              }`}
            >
              All Submissions ({submissions.length})
            </button>
          </div>

          <div className="card overflow-x-auto">
            {filteredSubmissions.length ? (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                  <tr>
                    <th className="p-4">Reg ID</th>
                    <th className="p-4">Participant</th>
                    <th className="p-4">Amount</th>
                    <th className="p-4">Submitted</th>
                    <th className="p-4">UPI / Ref ID</th>
                    <th className="p-4">Screenshot</th>
                    <th className="p-4">Status</th>
                    {isSuperAdmin && <th className="p-4">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredSubmissions.map((s) => (
                    <tr key={s.id} className="border-t border-ink/10">
                      <td className="p-4 font-mono text-xs font-bold">{s.registrationCode}</td>
                      <td className="p-4">
                        <div className="font-semibold">{s.participantName}</div>
                        <div className="text-xs text-ink/70">{s.participantEmail}</div>
                      </td>
                      <td className="p-4 font-display font-bold">INR {s.amount.toLocaleString("en-IN")}</td>
                      <td className="p-4 text-xs text-ink/70">{fmtDate(s.submittedAt)}</td>
                      <td className="p-4 font-mono text-xs">{s.transactionReference || "—"}</td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => {
                            setZoom(1);
                            setProofViewer(s);
                          }}
                          className="group relative overflow-hidden rounded-lg border border-ink/15 bg-white"
                        >
                          <img
                            src={`/api/booking/proof/${s.id}`}
                            alt={`Proof for ${s.registrationCode}`}
                            className="h-14 w-20 object-cover transition group-hover:scale-105"
                          />
                        </button>
                      </td>
                      <td className="p-4">
                        <span className={`font-display rounded-full px-3 py-1 text-xs font-bold ${payBadge[s.status]}`}>
                          {s.status.replace(/_/g, " ")}
                        </span>
                        {s.rejectionReason && (
                          <p className="mt-1 max-w-[180px] text-xs text-ember">{s.rejectionReason}</p>
                        )}
                      </td>
                      {isSuperAdmin && (
                        <td className="p-4">
                          {s.status === "PENDING_VERIFICATION" ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setApproveTarget(s)}
                                className="rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectReason("");
                                  setRejectTarget(s);
                                }}
                                className="rounded-full border border-ember/40 px-3.5 py-1.5 text-xs font-bold text-ember hover:bg-ember/10"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-ink/60">Reviewed by {s.reviewedByEmail || "admin"}</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-8 text-center text-sm text-ink/70">No payment proofs match this filter.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: CONFIRMED PARTICIPANTS */}
      {tab === "confirmed" && (
        <div className="card overflow-x-auto">
          {confirmedList.length ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                <tr>
                  <th className="p-4">Seat</th>
                  <th className="p-4">Reg ID</th>
                  <th className="p-4">Legal Name</th>
                  <th className="p-4">Contact</th>
                  <th className="p-4">Bike &amp; Licence</th>
                  <th className="p-4">Emergency Contact</th>
                  <th className="p-4">Confirmed</th>
                  <th className="p-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {confirmedList.map((r) => (
                  <tr key={r.id} className="border-t border-ink/10">
                    <td className="p-4 font-display text-base font-extrabold text-emerald-800">
                      #{r.seatNumber ?? "—"}
                    </td>
                    <td className="p-4 font-mono text-xs font-bold">{r.registrationId}</td>
                    <td className="p-4 font-semibold">
                      {r.legalName || r.fullName}
                      <span className="block text-xs font-normal text-ink/70">
                        Age {r.age} · {r.city}
                      </span>
                    </td>
                    <td className="p-4 text-xs">
                      <div>{r.email}</div>
                      <div className="text-ink/70">{r.phone}</div>
                    </td>
                    <td className="p-4 text-xs">
                      <div className="font-semibold">
                        {r.bikeModel} ({r.bikeRegistrationNumber || "—"})
                      </div>
                      <div className="text-ink/70">DL: {r.drivingLicenceNumber || "N/A"}</div>
                    </td>
                    <td className="p-4 text-xs">
                      <div>{r.emergencyContactName || "—"}</div>
                      <div className="text-ink/70">{r.emergencyContactPhone || "—"}</div>
                      {r.medicalInfo && <div className="mt-1 text-ember">Med: {r.medicalInfo}</div>}
                    </td>
                    <td className="p-4 text-xs text-ink/70">{fmtDate(r.confirmedAt)}</td>
                    <td className="p-4">
                      <form action={notAction}>
                        <input type="hidden" name="registrationDbId" value={r.id} />
                        <button
                          type="submit"
                          name="notifType"
                          value="RIDE_CONFIRMED"
                          disabled={notPending}
                          className="font-display text-xs font-bold text-ember underline"
                        >
                          Resend Pass
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-8 text-center text-sm text-ink/70">No participants have confirmed seats yet.</p>
          )}
        </div>
      )}

      {/* TAB 7: EXPIRED / REJECTED */}
      {tab === "expired" && (
        <div className="card overflow-x-auto">
          {expiredOrRejected.length ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/50 font-display text-xs uppercase tracking-wider text-ink/70">
                <tr>
                  <th className="p-4">Reg ID</th>
                  <th className="p-4">Participant</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Expired / Updated</th>
                  {isSuperAdmin && <th className="p-4">Action</th>}
                </tr>
              </thead>
              <tbody>
                {expiredOrRejected.map((r) => (
                  <tr key={r.id} className="border-t border-ink/10">
                    <td className="p-4 font-mono text-xs font-bold">{r.registrationId}</td>
                    <td className="p-4">
                      <div className="font-semibold">{r.fullName}</div>
                      <div className="text-xs text-ink/70">{r.email}</div>
                    </td>
                    <td className="p-4">
                      <span className={`font-display rounded-full px-3 py-1 text-xs font-bold ${regBadge[r.status]}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-ink/70">{fmtDate(r.expiredAt || r.confirmationDeadline)}</td>
                    {isSuperAdmin && (
                      <td className="p-4">
                        <button
                          type="button"
                          disabled={metrics.openForSelection === 0}
                          onClick={() => setReinstateTarget(r)}
                          className="font-display text-xs font-bold text-ember underline disabled:opacity-40"
                        >
                          Reinstate to Selected
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-8 text-center text-sm text-ink/70">No expired or rejected registrations.</p>
          )}
        </div>
      )}

      {/* MODAL: RANDOM / REPLACEMENT SELECTION */}
      {selectionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 md:p-8">
            <span className="eyebrow">
              {selectionModal === "REPLACEMENT" ? "Replacement Draw" : "Random Selection"}
            </span>
            <h3 className="mt-1">
              {selectionModal === "REPLACEMENT" ? "Select Replacement Participants" : "Select Participants"}
            </h3>
            <p className="mt-2 text-sm text-ink/75">
              Randomly draws from <strong>{metrics.totalWaitlist}</strong> eligible waitlisted entries using server-side cryptographic randomness. Max selectable right now: <strong>{Math.min(metrics.openForSelection, metrics.totalWaitlist)}</strong>.
            </p>
            <form action={selAction} className="mt-5 space-y-4">
              <input type="hidden" name="eventId" value={selectedEvent.id} />
              <input type="hidden" name="selectionType" value={selectionModal} />
              <label className="font-display block text-sm font-semibold">
                Number of participants to select
                <input
                  type="number"
                  name="count"
                  min={1}
                  max={Math.max(1, Math.min(metrics.openForSelection, metrics.totalWaitlist))}
                  value={selectionQty}
                  onChange={(e) => setSelectionQty(Number(e.target.value) || 1)}
                  required
                />
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setSelectionModal(null)} className="btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={selPending} className="btn">
                  {selPending ? "Selecting..." : "Confirm & Email Selected"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANUAL SELECT */}
      {manualCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 md:p-8">
            <span className="eyebrow">Manual Selection</span>
            <h3 className="mt-1">Select {manualCandidate.fullName}?</h3>
            <p className="mt-2 text-sm text-ink/75">
              This will move <strong>{manualCandidate.registrationId}</strong> ({manualCandidate.email}) from Waitlisted to Selected and send their private confirmation link with a {selectedEvent.confirmationDeadlineHours}h deadline.
            </p>
            <form action={selAction} className="mt-5 flex justify-end gap-3">
              <input type="hidden" name="eventId" value={selectedEvent.id} />
              <input type="hidden" name="selectionType" value="MANUAL" />
              <input type="hidden" name="registrationDbId" value={manualCandidate.id} />
              <button type="button" onClick={() => setManualCandidate(null)} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={selPending} className="btn">
                {selPending ? "Selecting..." : "Confirm Selection"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: APPROVE PAYMENT */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 md:p-8">
            <span className="eyebrow">Verify &amp; Confirm Seat</span>
            <h3 className="mt-1">Approve payment?</h3>
            <p className="mt-2 text-sm text-ink/75">
              Approving <strong>{approveTarget.participantName}</strong> ({approveTarget.registrationCode}) for{" "}
              <strong>INR {approveTarget.amount.toLocaleString("en-IN")}</strong> will immediately confirm their seat and email their final ride pass.
            </p>
            <form action={appAction} className="mt-5 flex justify-end gap-3">
              <input type="hidden" name="submissionId" value={approveTarget.id} />
              <button type="button" onClick={() => setApproveTarget(null)} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={appPending} className="btn">
                {appPending ? "Approving..." : "Approve & Confirm Seat"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REJECT PAYMENT */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 md:p-8">
            <span className="eyebrow">Reject Payment Proof</span>
            <h3 className="mt-1">Reject {rejectTarget.registrationCode}?</h3>
            <p className="mt-2 text-sm text-ink/75">
              Provide a clear reason. The participant will be notified and can re-upload a corrected screenshot if their confirmation deadline has not passed.
            </p>
            <form action={rejAction} className="mt-5 space-y-4">
              <input type="hidden" name="submissionId" value={rejectTarget.id} />
              <label className="font-display block text-sm font-semibold">
                Rejection reason
                <textarea
                  name="reason"
                  rows={3}
                  required
                  minLength={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Transaction ID mismatch or partial amount paid"
                />
              </label>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setRejectTarget(null)} className="btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={rejPending} className="btn">
                  {rejPending ? "Rejecting..." : "Reject & Notify"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REINSTATE EXPIRED */}
      {reinstateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 md:p-8">
            <span className="eyebrow">Manual Override</span>
            <h3 className="mt-1">Reinstate {reinstateTarget.fullName}?</h3>
            <p className="mt-2 text-sm text-ink/75">
              Reinstating <strong>{reinstateTarget.registrationId}</strong> moves them back to <strong>SELECTED</strong> with a fresh {selectedEvent.confirmationDeadlineHours}h deadline and emails a new confirmation link.
            </p>
            <form action={reinAction} className="mt-5 flex justify-end gap-3">
              <input type="hidden" name="registrationDbId" value={reinstateTarget.id} />
              <button type="button" onClick={() => setReinstateTarget(null)} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={reinPending} className="btn">
                {reinPending ? "Reinstating..." : "Confirm Reinstate"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ZOOMABLE SECURE PAYMENT PROOF VIEWER */}
      {proofViewer && (
        <div className="fixed inset-0 z-50 flex flex-col bg-ink/90 p-4 text-white backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
            <div className="text-sm">
              <span className="font-mono font-bold">{proofViewer.registrationCode}</span> · {proofViewer.participantName} ·
              INR {proofViewer.amount.toLocaleString("en-IN")}
              {proofViewer.transactionReference ? ` · Ref: ${proofViewer.transactionReference}` : ""}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.5).toFixed(1)))} className="btn-ghost !px-3 !py-1.5 !text-xs">
                −
              </button>
              <span className="font-mono text-xs">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))} className="btn-ghost !px-3 !py-1.5 !text-xs">
                +
              </button>
              <button type="button" onClick={() => setZoom(1)} className="btn-ghost !px-3 !py-1.5 !text-xs">
                Reset
              </button>
              <button type="button" onClick={() => setProofViewer(null)} className="btn !px-4 !py-1.5 !text-xs">
                Close
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-6 text-center">
            <img
              src={`/api/booking/proof/${proofViewer.id}`}
              alt={`Payment screenshot for ${proofViewer.registrationCode}`}
              style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
              className="mx-auto max-h-[75vh] rounded-xl bg-white object-contain shadow-2xl transition-transform duration-200"
            />
          </div>
        </div>
      )}
    </main>
  );
}
