import { completeEnded } from "@/lib/events";
import { expireOverdueSelections, sendDeadlineReminders } from "@/lib/bookings";
import { envVar } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = envVar("CRON_SECRET");
  if (!s || req.headers.get("authorization") !== `Bearer ${s}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const [completed, expiredSelections, remindersSent] = await Promise.all([
    completeEnded(),
    expireOverdueSelections(),
    sendDeadlineReminders(),
  ]);
  return Response.json({ completed, expiredSelections, remindersSent });
}
