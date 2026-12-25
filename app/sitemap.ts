import { db } from "@/lib/db";
import { envVar } from "@/lib/env";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const base = envVar("SITE_URL", "http://localhost:3000");
  const events = await db.event
    .findMany({ where: { status: { in: ["APPROVED", "COMPLETED"] } } })
    .catch((err) => {
      console.error("Failed to build event sitemap:", err);
      return [];
    });
  return [{ url: base }, { url: `${base}/events` }, { url: `${base}/partners` }, { url: `${base}/about` }, { url: `${base}/contact` }, ...events.map((e) => ({ url: `${base}/events/${e.slug}`, lastModified: e.updatedAt }))];
}
