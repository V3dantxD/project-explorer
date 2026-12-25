import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { envVar } from "./env";
const sign = (v: string) => {
  const s = envVar("AUTH_SECRET");
  if (!s || s.length < 32) throw new Error("Set AUTH_SECRET (32+ characters)");
  return createHmac("sha256", s).update(v).digest("hex");
};
export async function startSession(id: string) {
  const v = `${id}.${Date.now() + 6048e5}`;
  (await cookies()).set("px", `${v}.${sign(v)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 604800, path: "/" });
}
export async function endSession() {
  (await cookies()).delete("px");
}
export async function getUser() {
  const [id, exp, mac] = ((await cookies()).get("px")?.value ?? "").split(".");
  if (!id || !exp || !mac || !/^[a-f\d]{24}$/i.test(id)) return null;
  const good = sign(`${id}.${exp}`);
  if (mac.length !== good.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(good)) || +exp < Date.now()) return null;
  return db.user.findUnique({ where: { id } });
}
export async function requireUser(admin = false) {
  const user = await getUser();
  if (!user) redirect("/super-admin");
  if (admin && user.role !== "SUPER_ADMIN") redirect("/dashboard");
  return user;
}
