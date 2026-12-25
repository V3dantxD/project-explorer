"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { defaults } from "@/lib/content";
import { upload } from "@/lib/upload";
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim().slice(0, 3000);
export async function save(f: FormData) {
  await requireUser(true);
  const type = s(f, "type"), id = s(f, "id"), remove = s(f, "intent") === "delete";
  const order = parseInt(s(f, "order")) || 0;
  if (type === "partner") {
    if (remove) await db.partner.delete({ where: { id } });
    else {
      const url = s(f, "url"), name = s(f, "name");
      if (!name || !url.startsWith("https://")) throw new Error("Partner needs a name and an https link");
      const logo = await upload(f.get("logo"));
      const data = { name, url, about: s(f, "about"), order, ...(logo && { logo }) };
      id ? await db.partner.update({ where: { id }, data }) : await db.partner.create({ data });
    }
  }
  if (type === "review") {
    if (remove) await db.review.delete({ where: { id } });
    else {
      const data = { name: s(f, "name"), text: s(f, "text"), event: s(f, "event") || null, order, active: f.get("active") === "on" };
      if (!data.name || !data.text) throw new Error("Review needs a name and text");
      id ? await db.review.update({ where: { id }, data }) : await db.review.create({ data });
    }
  }
  if (type === "content")
    for (const key of Object.keys(defaults)) {
      const value = s(f, key);
      await db.websiteContent.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
  revalidatePath("/", "layout");
}
