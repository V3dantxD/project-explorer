import { saveEvent } from "@/app/actions";
import { appUtcOffset } from "@/lib/env";
const fields = [["title","Event title"],["category","Category"],["shortDescription","Short description"],["description","Full description","area"],["location","Location"],["startDate","Start date","date"],["endDate","End date","date"],["startTime","Start time","time"],["endTime","End time","time"],["registrationStart","Registration opens","datetime-local"],["registrationEnd","Registration closes","datetime-local"],["coverImage","Cover image URL (https)","url"],["gallery","Gallery image URLs, one per line","area"],["mapUrl","Google Maps link (optional)","url"],["ctaLabel","Booking button label (optional)"],["faqs","FAQs (optional)","area"],["organizerName","Organizer name"],["organizerEmail","Organizer email","email"],["organizerInstagram","Instagram username"],["details","Inclusions, what to bring, instructions, terms","area"]];
export default function EventForm({ e, admin }: { e?: any; admin?: boolean }) {
  const off = appUtcOffset();
  const mins = (off[0] === "-" ? -1 : 1) * (+off.slice(1, 3) * 60 + +off.slice(4));
  const val = (k: string) => { const v = e?.[k]; return v instanceof Date ? new Date(+v + mins * 6e4).toISOString().slice(0, 16) : Array.isArray(v) ? v.join("\n") : v ?? ""; };
  return (
    <form key={e?.id ?? "new"} action={saveEvent} className="card grid gap-5 p-6 sm:grid-cols-2 md:p-8">
      <input type="hidden" name="id" value={e?.id ?? ""} />
      {fields.map(([k, label, type]) => (
        <label key={k} className={`font-display text-sm font-semibold text-ink/80 ${type === "area" ? "sm:col-span-2" : ""}`}>{label}
          {type === "area" ? <textarea name={k} rows={4} defaultValue={val(k)} required={k === "description"} /> : <input name={k} type={type || "text"} defaultValue={val(k)} required={!["coverImage","mapUrl","ctaLabel"].includes(k)} />}
        </label>
      ))}
      <label className="font-display text-sm font-semibold text-ink/80">Upload cover (JPG, PNG or WebP)<input type="file" name="coverFile" accept="image/jpeg,image/png,image/webp" /></label>
      <label className="font-display text-sm font-semibold text-ink/80">Upload gallery images (under 4 MB per save)<input type="file" name="galleryFiles" multiple accept="image/jpeg,image/png,image/webp" /></label>
      <div className="flex flex-wrap gap-3 pt-2 sm:col-span-2">
        <button className="btn">{admin ? "Publish event" : "Submit for approval"}</button>
        {!admin && <button className="btn-outline" name="intent" value="draft">Save draft</button>}
      </div>
    </form>
  );
}
