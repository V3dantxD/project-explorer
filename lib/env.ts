const clean = (v?: string) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();

export function envVar(name: string, fallback = ""): string {
  return clean(process.env[name]) || fallback;
}

export function appTimeZone(): string {
  const tz = envVar("APP_TIMEZONE", "Asia/Kolkata");
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return tz;
  } catch {
    return "Asia/Kolkata";
  }
}

export function appUtcOffset(): string {
  const off = envVar("APP_UTC_OFFSET", "+05:30");
  return /^[+-]\d{2}:\d{2}$/.test(off) ? off : "+05:30";
}
