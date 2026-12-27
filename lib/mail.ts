import nodemailer from "nodemailer";
import { db } from "./db";
import { appTimeZone, envVar } from "./env";

export type NotificationType =
  | "WAITLIST_CONFIRMED"
  | "SELECTED"
  | "DEADLINE_REMINDER"
  | "FORM_SUBMITTED"
  | "PAYMENT_SUBMITTED"
  | "PAYMENT_APPROVED"
  | "PAYMENT_REJECTED"
  | "SELECTION_EXPIRED"
  | "REPLACEMENT_SELECTED"
  | "RIDE_CONFIRMED";

const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function formatDateTime(d?: Date | null) {
  if (!d) return "N/A";
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: appTimeZone(),
  });
}

function layoutEmail({
  eyebrow,
  title,
  greeting,
  bodyHtml,
  ctaLabel,
  ctaUrl,
  metaRows = [],
  footerNote,
}: {
  eyebrow: string;
  title: string;
  greeting: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  metaRows?: Array<[string, string]>;
  footerNote?: string;
}) {
  const rowsHtml = metaRows.length
    ? `<table style="width:100%;border-collapse:collapse;margin:20px 0;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid rgba(22,27,25,0.1);">
        ${metaRows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:10px 14px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:rgba(22,27,25,0.6);border-bottom:1px solid rgba(22,27,25,0.08);">${escapeHtml(k)}</td><td style="padding:10px 14px;font-size:14px;font-weight:600;color:#161b19;text-align:right;border-bottom:1px solid rgba(22,27,25,0.08);">${escapeHtml(v)}</td></tr>`,
          )
          .join("")}
      </table>`
    : "";

  const ctaHtml =
    ctaLabel && ctaUrl
      ? `<div style="margin:24px 0 8px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#d9541e;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:999px;">${escapeHtml(ctaLabel)}</a></div>`
      : "";

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:28px;color:#161b19;background:#eef0ea;border-radius:18px;">
      <p style="font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#d9541e;margin:0 0 8px;">Project Explorer · ${escapeHtml(eyebrow)}</p>
      <h2 style="margin:0 0 14px;font-size:24px;line-height:1.25;color:#161b19;">${escapeHtml(title)}</h2>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hi ${escapeHtml(greeting)},</p>
      <div style="font-size:15px;line-height:1.6;color:#161b19;">${bodyHtml}</div>
      ${rowsHtml}
      ${ctaHtml}
      ${footerNote ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:rgba(22,27,25,0.68);">${escapeHtml(footerNote)}</p>` : ""}
    </div>
  `;
}

export async function deliverEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ devFallback: boolean }> {
  const resendKey = envVar("RESEND_API_KEY");
  const from = envVar("SMTP_FROM") || envVar("SMTP_USER") || "Project Explorer <onboarding@resend.dev>";

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("Resend email failed:", res.status, detail);
      throw new Error("Could not send email via Resend.");
    }
    return { devFallback: false };
  }

  const smtpUser = envVar("SMTP_USER");
  const rawPass = envVar("SMTP_PASS");
  const defaultHost = /@(gmail|googlemail)\.com$/i.test(smtpUser) ? "smtp.gmail.com" : "";
  const smtpHost = envVar("SMTP_HOST", defaultHost);
  const smtpPass = smtpHost === "smtp.gmail.com" ? rawPass.replace(/\s+/g, "") : rawPass;
  const smtpPort = Number(envVar("SMTP_PORT", "587")) || 587;

  if (smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({
      from: envVar("SMTP_FROM") || smtpUser,
      to,
      subject,
      text,
      html,
    });
    return { devFallback: false };
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`\n[DEV EMAIL -> ${to}] ${subject}\n${text}\n`);
    return { devFallback: true };
  }

  throw new Error("Email service is not configured. Add RESEND_API_KEY or SMTP settings in environment variables.");
}

export function getEmailProviderStatus(): { configured: boolean; label: string } {
  if (envVar("RESEND_API_KEY")) return { configured: true, label: "Resend API" };
  const smtpUser = envVar("SMTP_USER");
  const smtpPass = envVar("SMTP_PASS");
  const defaultHost = /@(gmail|googlemail)\.com$/i.test(smtpUser) ? "smtp.gmail.com" : "";
  const smtpHost = envVar("SMTP_HOST", defaultHost);
  if (smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      label: smtpHost === "smtp.gmail.com" ? `Gmail SMTP (${smtpUser})` : `SMTP (${smtpHost})`,
    };
  }
  return { configured: false, label: "Not configured (dev console fallback only)" };
}

export async function sendOtpEmail(to: string, code: string): Promise<{ devFallback: boolean }> {
  const subject = "Your Project Explorer Super Admin verification code";
  const text = `Your one-time verification code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`;
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#161b19;background:#eef0ea;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#d9541e;margin:0 0 8px;">Project Explorer · Super Admin 2FA</p>
      <h2 style="margin:0 0 12px;font-size:22px;">Verification code</h2>
      <p style="margin:0 0 20px;line-height:1.5;">Use the one-time code below to finish signing in. It expires in <strong>10 minutes</strong>.</p>
      <div style="background:#ffffff;border:1px solid rgba(22,27,25,0.12);border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#161b19;">
        ${code}
      </div>
      <p style="margin:20px 0 0;font-size:13px;color:rgba(22,27,25,0.65);">If you didn’t attempt to sign in, you can safely ignore this message and change your admin password.</p>
    </div>
  `;
  return deliverEmail({ to, subject, text, html });
}

export type BookingEmailInput = {
  type: NotificationType;
  actionKey?: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  eventDate?: string;
  eventLocation?: string;
  eventTime?: string;
  registrationDbId: string;
  registrationCode: string;
  recipientEmail: string;
  recipientName: string;
  confirmUrl?: string;
  statusUrl?: string;
  deadline?: Date | null;
  amount?: number;
  rejectionReason?: string | null;
  seatNumber?: number | null;
};

export function buildBookingEmail(input: BookingEmailInput): { subject: string; text: string; html: string } {
  const siteUrl = envVar("SITE_URL", "http://localhost:3000").replace(/\/$/, "");
  const eventUrl = `${siteUrl}/events/${input.eventSlug}`;
  const feeText = input.amount && input.amount > 0 ? `INR ${input.amount.toLocaleString("en-IN")}` : "Free";
  const deadlineText = formatDateTime(input.deadline);

  switch (input.type) {
    case "WAITLIST_CONFIRMED": {
      const subject = `Waitlist confirmed: ${input.eventTitle} (${input.registrationCode})`;
      const text = `Hi ${input.recipientName}, you're added to the waitlist for ${input.eventTitle}. Registration ID: ${input.registrationCode}. Check status: ${input.statusUrl || eventUrl}`;
      const html = layoutEmail({
        eyebrow: "Waitlist Registration",
        title: `You're on the waitlist for ${input.eventTitle}`,
        greeting: input.recipientName,
        bodyHtml: `<p>You're successfully added to the waitlist! We'll notify you if you're selected for this experience.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Experience", input.eventTitle],
          ["Status", "Waitlisted"],
        ],
        ctaLabel: input.statusUrl ? "Check Registration Status" : "View Experience",
        ctaUrl: input.statusUrl || eventUrl,
        footerNote: "Keep your Registration ID safe. No account is needed to check your status.",
      });
      return { subject, text, html };
    }

    case "SELECTED": {
      const subject = `You're selected! Confirm your spot for ${input.eventTitle}`;
      const text = `Hi ${input.recipientName}, you have been selected for ${input.eventTitle}. Complete your final details and upload payment proof before ${deadlineText}: ${input.confirmUrl}`;
      const html = layoutEmail({
        eyebrow: "Selection Notice",
        title: `You've been selected for ${input.eventTitle}`,
        greeting: input.recipientName,
        bodyHtml: `<p>Congratulations! Your registration was selected from the waitlist. Being selected does not confirm your seat yet — please complete the final participant form and submit payment proof before the deadline.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Fee Payable", feeText],
          ["Confirm Before", deadlineText],
        ],
        ctaLabel: "Complete Final Registration",
        ctaUrl: input.confirmUrl || eventUrl,
        footerNote: "This personal link is unique to your selection and expires after the deadline.",
      });
      return { subject, text, html };
    }

    case "REPLACEMENT_SELECTED": {
      const subject = `Replacement spot opened: Confirm ${input.eventTitle}`;
      const text = `Hi ${input.recipientName}, a replacement seat opened for ${input.eventTitle} and you have been selected! Complete registration and payment before ${deadlineText}: ${input.confirmUrl}`;
      const html = layoutEmail({
        eyebrow: "Replacement Selection",
        title: `A spot opened for ${input.eventTitle}`,
        greeting: input.recipientName,
        bodyHtml: `<p>A seat reopened from an earlier round and your registration has been selected as a replacement participant. Complete your confirmation form and upload payment proof before the deadline to lock in your spot.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Fee Payable", feeText],
          ["Confirm Before", deadlineText],
        ],
        ctaLabel: "Claim & Complete Registration",
        ctaUrl: input.confirmUrl || eventUrl,
        footerNote: "Seats are confirmed only after payment verification.",
      });
      return { subject, text, html };
    }

    case "DEADLINE_REMINDER": {
      const subject = `Reminder: Complete confirmation for ${input.eventTitle}`;
      const text = `Hi ${input.recipientName}, reminder to complete your registration and payment proof for ${input.eventTitle} before ${deadlineText}: ${input.confirmUrl}`;
      const html = layoutEmail({
        eyebrow: "Deadline Reminder",
        title: `Action needed before ${deadlineText}`,
        greeting: input.recipientName,
        bodyHtml: `<p>Your selection hold for <strong>${escapeHtml(input.eventTitle)}</strong> is still awaiting completion. Submit your participant form and payment screenshot before the deadline or your spot will reopen for the waitlist.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Deadline", deadlineText],
        ],
        ctaLabel: "Complete Confirmation Now",
        ctaUrl: input.confirmUrl || eventUrl,
      });
      return { subject, text, html };
    }

    case "FORM_SUBMITTED": {
      const subject = `Final details received for ${input.eventTitle}`;
      const text = `Hi ${input.recipientName}, we received your final registration details for ${input.eventTitle}. Next step: complete payment and upload your screenshot before ${deadlineText}: ${input.confirmUrl}`;
      const html = layoutEmail({
        eyebrow: "Form Submitted",
        title: "Participant details saved — payment next",
        greeting: input.recipientName,
        bodyHtml: `<p>Your final registration details for <strong>${escapeHtml(input.eventTitle)}</strong> are saved. To confirm your seat, please pay via the organizer QR code and upload your payment proof before the deadline.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Fee Payable", feeText],
          ["Deadline", deadlineText],
        ],
        ctaLabel: "Proceed to Payment Upload",
        ctaUrl: input.confirmUrl || eventUrl,
      });
      return { subject, text, html };
    }

    case "PAYMENT_SUBMITTED": {
      const subject = `Payment proof received: ${input.eventTitle} (${input.registrationCode})`;
      const text = `Hi ${input.recipientName}, your payment proof for ${input.eventTitle} has been submitted and is under organizer review.`;
      const html = layoutEmail({
        eyebrow: "Payment Under Review",
        title: "Payment proof submitted",
        greeting: input.recipientName,
        bodyHtml: `<p>Your payment proof has been submitted successfully. The organizer will verify your payment and confirm your participation shortly.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Amount", feeText],
          ["Status", "Pending Verification"],
        ],
        ctaLabel: input.confirmUrl ? "View Payment Status" : undefined,
        ctaUrl: input.confirmUrl,
      });
      return { subject, text, html };
    }

    case "PAYMENT_APPROVED": {
      const subject = `Payment approved for ${input.eventTitle} (${input.registrationCode})`;
      const text = `Hi ${input.recipientName}, your payment for ${input.eventTitle} has been approved by the organizer.`;
      const html = layoutEmail({
        eyebrow: "Payment Approved",
        title: "Your payment is verified",
        greeting: input.recipientName,
        bodyHtml: `<p>Great news — our team has verified and approved your payment for <strong>${escapeHtml(input.eventTitle)}</strong>.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Amount Verified", feeText],
          ["Seat Number", input.seatNumber ? `#${input.seatNumber}` : "Assigned"],
        ],
        ctaLabel: input.confirmUrl ? "View Confirmation Pass" : "View Experience",
        ctaUrl: input.confirmUrl || eventUrl,
      });
      return { subject, text, html };
    }

    case "PAYMENT_REJECTED": {
      const reason = input.rejectionReason || "Payment proof could not be verified.";
      const subject = `Payment issue for ${input.eventTitle} (${input.registrationCode})`;
      const text = `Hi ${input.recipientName}, your payment proof for ${input.eventTitle} was rejected. Reason: ${reason}. If your deadline (${deadlineText}) has not expired, resubmit here: ${input.confirmUrl}`;
      const html = layoutEmail({
        eyebrow: "Payment Rejected",
        title: "Action required: Resubmit payment proof",
        greeting: input.recipientName,
        bodyHtml: `<p>Your submitted payment proof could not be verified for the following reason:</p><p style="padding:12px 14px;background:#ffffff;border-left:4px solid #d9541e;border-radius:8px;"><strong>${escapeHtml(reason)}</strong></p><p>If your confirmation deadline has not expired, you may upload a corrected payment screenshot using your confirmation link.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Deadline", deadlineText],
        ],
        ctaLabel: "Upload Corrected Proof",
        ctaUrl: input.confirmUrl || eventUrl,
      });
      return { subject, text, html };
    }

    case "SELECTION_EXPIRED": {
      const subject = `Selection expired: ${input.eventTitle} (${input.registrationCode})`;
      const text = `Hi ${input.recipientName}, your confirmation deadline for ${input.eventTitle} has expired and your reserved seat was reopened for the waitlist.`;
      const html = layoutEmail({
        eyebrow: "Selection Expired",
        title: "Confirmation window closed",
        greeting: input.recipientName,
        bodyHtml: `<p>Your confirmation deadline for <strong>${escapeHtml(input.eventTitle)}</strong> passed before registration & payment were completed, so the reserved seat has been released back to the pool.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Status", "Expired"],
        ],
        ctaLabel: "Browse Upcoming Experiences",
        ctaUrl: `${siteUrl}/events`,
      });
      return { subject, text, html };
    }

    case "RIDE_CONFIRMED": {
      const subject = `Ride confirmed! Seat #${input.seatNumber || ""} — ${input.eventTitle}`;
      const text = `Hi ${input.recipientName}, your participation in ${input.eventTitle} is officially CONFIRMED! Seat #${input.seatNumber || "Assigned"}. Date: ${input.eventDate || ""}, Location: ${input.eventLocation || ""}.`;
      const html = layoutEmail({
        eyebrow: "Final Ride Confirmation",
        title: `You're confirmed for ${input.eventTitle}!`,
        greeting: input.recipientName,
        bodyHtml: `<p>Pack your gear — your registration and payment are verified and your seat is officially confirmed.</p>`,
        metaRows: [
          ["Registration ID", input.registrationCode],
          ["Confirmed Seat", input.seatNumber ? `#${input.seatNumber}` : "Confirmed"],
          ["Dates", input.eventDate || "See trip page"],
          ["Timing", input.eventTime || "See trip page"],
          ["Location", input.eventLocation || "See trip page"],
        ],
        ctaLabel: "View Confirmation Pass",
        ctaUrl: input.confirmUrl || eventUrl,
        footerNote: "Keep this email and your Registration ID handy for check-in.",
      });
      return { subject, text, html };
    }
  }
}

export async function sendBookingNotification(input: BookingEmailInput): Promise<{ ok: boolean; devFallback: boolean; skipped?: boolean; error?: string }> {
  if (input.actionKey) {
    const existing = await db.notificationLog
      .findFirst({
        where: {
          registrationId: input.registrationDbId,
          type: input.type,
          actionKey: input.actionKey,
          status: { in: ["SENT", "DEV_LOG"] },
        },
      })
      .catch(() => null);
    if (existing) return { ok: true, devFallback: existing.status === "DEV_LOG", skipped: true };
  }

  const { subject, text, html } = buildBookingEmail(input);
  try {
    const res = await deliverEmail({ to: input.recipientEmail, subject, text, html });
    await db.notificationLog
      .create({
        data: {
          eventId: input.eventId,
          registrationId: input.registrationDbId,
          recipient: input.recipientEmail,
          type: input.type,
          actionKey: input.actionKey || "",
          subject,
          status: res.devFallback ? "DEV_LOG" : "SENT",
        },
      })
      .catch(() => {});
    return { ok: true, devFallback: res.devFallback };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Email send failed";
    console.error(`Notification [${input.type}] failed for ${input.recipientEmail}:`, err);
    await db.notificationLog
      .create({
        data: {
          eventId: input.eventId,
          registrationId: input.registrationDbId,
          recipient: input.recipientEmail,
          type: input.type,
          actionKey: input.actionKey || "",
          subject,
          status: "FAILED",
          error: msg.slice(0, 500),
        },
      })
      .catch(() => {});
    return { ok: false, devFallback: false, error: msg };
  }
}
