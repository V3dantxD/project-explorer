import { db } from "../lib/db";
import { hash } from "../lib/password";
import { defaultPartners, defaultReviews } from "../lib/content";
async function main() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase(), pw = process.env.ADMIN_PASSWORD;
  if (!email || !pw) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD");
  const admin = await db.user.upsert({ where: { email }, update: {}, create: { email, password: hash(pw), role: "SUPER_ADMIN" } });
  for (const [slug, title, date, status] of [["sample-ridge-camp", "Ridge camp under open skies", "2027-02-13", "APPROVED"], ["sample-coast-walk", "The long coast walk", "2026-10-10", "COMPLETED"]] as const)
    await db.event.upsert({ where: { slug }, update: {}, create: { slug, title, status, category: "Adventure", shortDescription: "A sample experience for demonstration.", description: "Replace this with the real itinerary.", location: "Gujarat", startDate: date, endDate: date, startTime: "07:00", endTime: "18:00", registrationStart: new Date("2026-09-01"), registrationEnd: new Date(date), coverImage: `https://picsum.photos/seed/${slug}/1200/900`, organizerName: "Sample host", organizerEmail: "host@example.com", organizerInstagram: "example", hostId: admin.id } });
  await db.review.deleteMany({ where: { name: { in: ["Sample reviewer", "Second sample"] } } });
  if (!(await db.review.count())) await db.review.createMany({ data: defaultReviews });
  await db.partner.deleteMany({ where: { name: "Sample partner" } });
  if (!(await db.partner.count())) await db.partner.createMany({ data: defaultPartners });
}
main().finally(() => db.$disconnect());
