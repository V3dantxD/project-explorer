import { db } from "./db";
import { appTimeZone } from "./env";
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: appTimeZone() }).format(new Date());
/** An event completes on the day after its end date. */
export const completeEnded = () => db.event.updateMany({ where: { status: "APPROVED", endDate: { lt: today() } }, data: { status: "COMPLETED" } });
export const upcoming = async () => {
  try {
    return await db.event.findMany({ where: { status: "APPROVED", endDate: { gte: today() } }, orderBy: { startDate: "asc" } });
  } catch (err) {
    console.error("Failed to fetch upcoming events:", err);
    return [];
  }
};
export const past = async () => {
  try {
    return await db.event.findMany({ where: { OR: [{ status: "COMPLETED" }, { status: "APPROVED", endDate: { lt: today() } }] }, orderBy: { endDate: "desc" } });
  } catch (err) {
    console.error("Failed to fetch past events:", err);
    return [];
  }
};
export const regState = (e: { status: string; endDate: string; registrationStart: Date; registrationEnd: Date }) =>
  e.status !== "APPROVED" || e.endDate < today() || new Date() > e.registrationEnd ? "Registration closed" : new Date() < e.registrationStart ? "Registration opens soon" : "open";
