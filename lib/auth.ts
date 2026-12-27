import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { envVar } from "./env";

const secret = () => {
  const s = envVar("AUTH_SECRET");
  if (!s || s.length < 32) throw new Error("Set AUTH_SECRET (32+ characters)");
  return s;
};

const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("hex");

export const hashOtp = (challengeId: string, code: string) =>
  createHmac("sha256", secret()).update(`${challengeId}:${code}`).digest("hex");

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local[0]}${"*".repeat(Math.min(6, Math.max(2, local.length - 2)))}${local[local.length - 1]}@${domain}`;
}

export async function startSession(id: string) {
  const v = `${id}.${Date.now() + 6048e5}`;
  (await cookies()).set("px", `${v}.${sign(v)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 604800,
    path: "/",
  });
}

export async function endSession() {
  (await cookies()).delete("px");
}

export async function startChallengeCookie(challengeId: string) {
  const v = `${challengeId}.${Date.now() + 600_000}`;
  (await cookies()).set("px_2fa", `${v}.${sign(v)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
}

export async function getChallengeId(): Promise<string | null> {
  const [id, exp, mac] = ((await cookies()).get("px_2fa")?.value ?? "").split(".");
  if (!id || !exp || !mac || !/^[a-f\d]{24}$/i.test(id)) return null;
  const good = sign(`${id}.${exp}`);
  if (mac.length !== good.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(good)) || +exp < Date.now()) {
    return null;
  }
  return id;
}

export async function clearChallengeCookie() {
  (await cookies()).delete("px_2fa");
}

export async function getUser() {
  const [id, exp, mac] = ((await cookies()).get("px")?.value ?? "").split(".");
  if (!id || !exp || !mac || !/^[a-f\d]{24}$/i.test(id)) return null;
  const good = sign(`${id}.${exp}`);
  if (mac.length !== good.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(good)) || +exp < Date.now()) {
    return null;
  }
  return db.user.findUnique({ where: { id } });
}

export async function requireUser(admin = false) {
  const user = await getUser();
  if (!user) redirect("/super-admin");
  if (admin && user.role !== "SUPER_ADMIN") redirect("/dashboard");
  return user;
}
