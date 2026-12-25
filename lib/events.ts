import { db } from "./db";
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TIMEZONE || "Asia/Kolkata" }).format(new Date());
/** An event completes on the day after its end date. */
export const completeEnded = () => db.event.updateMany({ where: { status: "APPROVED", endDate: { lt: today() } }, data: { status: "COMPLETED" } });
export const upcoming = () => db.event.findMany({ where: { status: "APPROVED", endDate: { gte: today() } }, orderBy: { startDate: "asc" } });
export const past = () => db.event.findMany({ where: { OR: [{ status: "COMPLETED" }, { status: "APPROVED", endDate: { lt: today() } }] }, orderBy: { endDate: "desc" } });
export const regState = (e: { status: string; endDate: string; registrationStart: Date; registrationEnd: Date }) =>
  e.status !== "APPROVED" || e.endDate < today() || new Date() > e.registrationEnd ? "Registration closed" : new Date() < e.registrationStart ? "Registration opens soon" : "open";
