import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { content } from "@/lib/content";
import { save } from "./actions";

function Row({ type, item, fields }: { type: string; item?: any; fields: string[] }) {
  return (
    <form action={save} className="card mb-5 grid gap-4 p-6 sm:grid-cols-2">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="id" value={item?.id ?? ""} />
      {fields.map((k) => (
        <label key={k} className="font-display text-sm font-semibold capitalize">
          {k}
          <input name={k} defaultValue={item?.[k] ?? ""} />
        </label>
      ))}
      {type === "partner" && (
        <label className="font-display text-sm font-semibold">
          Logo
          <input type="file" name="logo" accept="image/jpeg,image/png,image/webp" />
        </label>
      )}
      {type === "review" && (
        <label className="font-display flex items-center gap-2 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" name="active" defaultChecked={item?.active ?? true} className="!mt-0 !inline !w-auto" />
          Show on site
        </label>
      )}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button className="btn">{item ? "Save changes" : "Add " + type}</button>
        {item && <button className="btn-outline" name="intent" value="delete">Delete</button>}
      </div>
    </form>
  );
}

export default async function Content() {
  await requireUser(true);
  const [c, partners, reviews] = await Promise.all([
    content(),
    db.partner.findMany({ orderBy: { order: "asc" } }),
    db.review.findMany({ orderBy: { order: "asc" } }),
  ]);
  const p = ["name", "url", "about", "order"];
  const r = ["name", "text", "event", "order"];

  return (
    <main className="wrap">
      <p className="mb-6">
        <Link className="btn-outline" href="/super-admin">← Back to Super Admin</Link>
      </p>

      <h2>Site content</h2>
      <form action={save} className="card mb-14 space-y-4 p-6 md:p-8">
        <input type="hidden" name="type" value="content" />
        {Object.entries(c).map(([k, v]) => (
          <label key={k} className="font-display block text-sm font-semibold capitalize">
            {k}
            <textarea name={k} defaultValue={v} rows={2} />
          </label>
        ))}
        <button className="btn">Save content</button>
      </form>

      <h2 className="mb-6">Partners</h2>
      {partners.map((x) => <Row key={x.id} type="partner" item={x} fields={p} />)}
      <Row type="partner" fields={p} />

      <h2 className="mt-14 mb-6">Reviews</h2>
      {reviews.map((x) => <Row key={x.id} type="review" item={x} fields={r} />)}
      <Row type="review" fields={r} />
    </main>
  );
}
