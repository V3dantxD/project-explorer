import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { hashToken } from "@/lib/bookings";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ submissionId: string }> },
) {
  const { submissionId } = await params;
  if (!/^[a-f\d]{24}$/i.test(submissionId)) {
    return new Response("Not found", { status: 404 });
  }

  const submission = await db.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: { event: { select: { hostId: true } } },
  });
  if (!submission) return new Response("Not found", { status: 404 });

  const user = await getUser();
  let authorized = false;

  if (user) {
    if (user.role === "SUPER_ADMIN") authorized = true;
    else if (user.role === "EVENT_HOST" && submission.event.hostId === user.id) authorized = true;
  } else {
    const url = new URL(req.url);
    const rawToken = url.searchParams.get("token") || "";
    if (rawToken) {
      const tokenRow = await db.selectionToken.findUnique({
        where: { tokenHash: hashToken(rawToken) },
      });
      if (tokenRow && !tokenRow.revokedAt && tokenRow.registrationId === submission.registrationId) {
        authorized = true;
      }
    }
  }

  if (!authorized) {
    return new Response("Forbidden", { status: 403 });
  }

  const img = await db.uploadedImage.findUnique({
    where: { id: submission.screenshotImageId },
  });
  if (!img) return new Response("Image not found", { status: 404 });

  return new Response(Buffer.from(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
