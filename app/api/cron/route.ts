import { completeEnded } from "@/lib/events";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const s = process.env.CRON_SECRET;
  if (!s || req.headers.get("authorization") !== `Bearer ${s}`) return new Response("Unauthorized", { status: 401 });
  return Response.json(await completeEnded());
}
