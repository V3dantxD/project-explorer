import { saveEvent } from "@/app/actions";
import { appUtcOffset } from "@/lib/env";

const fields = [
  ["title", "Event title"],
  ["category", "Category"],
  ["shortDescription", "Short description"],
  ["description", "Full description", "area"],
  ["location", "Location"],
  ["startDate", "Start date", "date"],
  ["endDate", "End date", "date"],
  ["startTime", "Start time", "time"],
  ["endTime", "End time", "time"],
  ["registrationStart", "Registration opens", "datetime-local"],
  ["registrationEnd", "Registration closes", "datetime-local"],
  ["coverImage", "Cover image URL (https)", "url"],
  ["gallery", "Gallery image URLs, one per line", "area"],
  ["mapUrl", "Google Maps link (optional)", "url"],
  ["ctaLabel", "Booking button label (optional)"],
  ["faqs", "FAQs (optional)", "area"],
  ["organizerName", "Organizer name"],
  ["organizerEmail", "Organizer email", "email"],
  ["organizerInstagram", "Instagram username"],
  ["details", "Inclusions, what to bring, instructions, terms", "area"],
];

export default function EventForm({ e, admin }: { e?: any; admin?: boolean }) {
  const off = appUtcOffset();
  const mins = (off[0] === "-" ? -1 : 1) * (+off.slice(1, 3) * 60 + +off.slice(4));
  const val = (k: string) => {
    const v = e?.[k];
    return v instanceof Date
      ? new Date(+v + mins * 6e4).toISOString().slice(0, 16)
      : Array.isArray(v)
        ? v.join("\n")
        : v ?? "";
  };
  const visibleFields = admin ? fields.filter(([k]) => k !== "coverImage") : fields;

  return (
    <form key={e?.id ?? "new"} action={saveEvent} className="card grid gap-5 p-6 sm:grid-cols-2 md:p-8">
      <input type="hidden" name="id" value={e?.id ?? ""} />
      {visibleFields.map(([k, label, type]) => (
        <label
          key={k}
          className={`font-display text-sm font-semibold text-ink/80 ${type === "area" ? "sm:col-span-2" : ""}`}
        >
          {label}
          {type === "area" ? (
            <textarea name={k} rows={4} defaultValue={val(k)} required={k === "description"} />
          ) : (
            <input
              name={k}
              type={type || "text"}
              defaultValue={val(k)}
              required={!["coverImage", "mapUrl", "ctaLabel"].includes(k)}
            />
          )}
        </label>
      ))}

      <div className="rounded-xl border border-ink/10 bg-mist/60 p-4 sm:col-span-2">
        <label className="font-display block text-sm font-semibold text-ink/85">
          {admin ? "Cover image (upload from device)" : "Upload cover (JPG, PNG or WebP)"}
          <input
            type="file"
            name="coverFile"
            accept="image/jpeg,image/png,image/webp"
            required={Boolean(admin && !e?.coverImage)}
          />
        </label>
        {e?.coverImage && (
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <img
              src={e.coverImage}
              alt={e.title || "Current cover"}
              className="h-20 w-28 rounded-lg border border-ink/15 object-cover"
            />
            <p className="text-xs text-ink/65">
              Current cover image. Choose a file above from your device only if you want to replace it.
            </p>
          </div>
        )}
      </div>

      <label className="font-display text-sm font-semibold text-ink/80 sm:col-span-2">
        Upload gallery images (under 4 MB per save)
        <input type="file" name="galleryFiles" multiple accept="image/jpeg,image/png,image/webp" />
      </label>

      <div className="rounded-2xl border border-ink/15 bg-mist/40 p-5 sm:col-span-2">
        <span className="eyebrow">Booking Configuration</span>
        <h4 className="mt-1 mb-4 text-lg font-bold">Waitlist, Capacity &amp; Payment Settings</h4>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="font-display flex items-center gap-2.5 text-sm font-semibold text-ink/85">
            <input
              type="checkbox"
              name="bookingEnabled"
              defaultChecked={e?.bookingEnabled ?? true}
              className="!mt-0 !inline !w-auto"
            />
            Enable registrations (bookingEnabled)
          </label>

          <label className="font-display flex items-center gap-2.5 text-sm font-semibold text-ink/85">
            <input
              type="checkbox"
              name="waitlistEnabled"
              defaultChecked={e?.waitlistEnabled ?? true}
              className="!mt-0 !inline !w-auto"
            />
            Allow waitlist sign-ups (waitlistEnabled)
          </label>

          <label className="font-display text-sm font-semibold text-ink/80">
            Booking status
            <select name="bookingStatus" defaultValue={e?.bookingStatus ?? "OPEN"}>
              <option value="OPEN">OPEN</option>
              <option value="CLOSED">CLOSED</option>
              <option value="FULL">FULL</option>
            </select>
          </label>

          <label className="font-display text-sm font-semibold text-ink/80">
            Maximum confirmed participants
            <input type="number" name="maxParticipants" min={1} max={10000} defaultValue={e?.maxParticipants ?? 20} required />
          </label>

          <label className="font-display text-sm font-semibold text-ink/80">
            Participants selected per round
            <input type="number" name="selectionCount" min={1} max={10000} defaultValue={e?.selectionCount ?? 10} required />
          </label>

          <label className="font-display text-sm font-semibold text-ink/80">
            Confirmation deadline (hours)
            <input
              type="number"
              name="confirmationDeadlineHours"
              min={1}
              max={720}
              defaultValue={e?.confirmationDeadlineHours ?? 24}
              required
            />
          </label>

          <label className="font-display text-sm font-semibold text-ink/80">
            Participation fee (INR, 0 for free)
            <input type="number" name="feeAmount" min={0} max={500000} defaultValue={e?.feeAmount ?? 0} required />
          </label>

          {admin && (
            <label className="font-display flex items-center gap-2.5 self-end pb-2 text-sm font-semibold text-ink/85">
              <input
                type="checkbox"
                name="hostCanSelect"
                defaultChecked={e?.hostCanSelect ?? false}
                className="!mt-0 !inline !w-auto"
              />
              Allow assigned host to run selection rounds
            </label>
          )}

          <div className="rounded-xl border border-ink/10 bg-white p-4 sm:col-span-2">
            <label className="font-display block text-sm font-semibold text-ink/85">
              Event payment QR code (JPG, PNG or WebP)
              <input type="file" name="paymentQrFile" accept="image/jpeg,image/png,image/webp" />
            </label>
            {e?.paymentQrImage && (
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <img
                  src={e.paymentQrImage}
                  alt="Payment QR"
                  className="h-24 w-24 rounded-lg border border-ink/15 bg-white object-contain p-1"
                />
                <p className="text-xs text-ink/65">
                  Current payment QR for this event. Upload a new image from your device to replace it.
                </p>
              </div>
            )}
          </div>

          <label className="font-display text-sm font-semibold text-ink/80 sm:col-span-2">
            Payment instructions (UPI ID, notes, etc.)
            <textarea name="paymentInstructions" rows={3} defaultValue={e?.paymentInstructions ?? ""} />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 pt-2 sm:col-span-2">
        <button className="btn">{admin ? "Publish event" : "Submit for approval"}</button>
        {!admin && (
          <button className="btn-outline" name="intent" value="draft">
            Save draft
          </button>
        )}
      </div>
    </form>
  );
}
