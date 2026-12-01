import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import nodemailer from "npm:nodemailer@7";

const required = ["ZOHO_SMTP_HOST", "ZOHO_APP_PASSWORD", "TPS_EMAIL_WEBHOOK_SECRET"] as const;

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const expected = Deno.env.get("TPS_EMAIL_WEBHOOK_SECRET");
  const supplied = req.headers.get("x-tps-email-secret");
  if (!expected || !supplied || supplied !== expected) {
    return new Response("Unauthorized", { status: 401 });
  }

  for (const key of required) {
    if (!Deno.env.get(key)) {
      console.error(`Missing required environment variable: ${key}`);
      return new Response("Email service is not configured", { status: 503 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const type = payload.type;
  if (type !== "new_signup" && type !== "new_support_ticket") {
    return new Response("Unsupported event", { status: 400 });
  }

  const host = Deno.env.get("ZOHO_SMTP_HOST")!;
  const port = Number(Deno.env.get("ZOHO_SMTP_PORT") || "465");
  if (port !== 465) return new Response("Only SMTP port 465 is supported", { status: 503 });

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: true,
    auth: {
      user: Deno.env.get("ZOHO_SMTP_USER") || "support@theparkingspace.in",
      pass: Deno.env.get("ZOHO_APP_PASSWORD")!,
    },
  });

  const isTicket = type === "new_support_ticket";
  const subject = isTicket ? "New support ticket received" : "New member signup";
  const fields = isTicket
    ? [
        ["Ticket ID", payload.ticket_id],
        ["Member name", payload.name],
        ["Member email", payload.email],
        ["Member phone", payload.phone],
        ["Subject", payload.subject],
        ["Description", payload.description],
        ["Submitted", payload.created_at],
      ]
    : [
        ["Member name", payload.name],
        ["Member email", payload.email],
        ["Member phone", payload.phone],
        ["Signed up", payload.created_at],
      ];

  const html = `<div style="font-family:Arial,sans-serif;line-height:1.5">
    <h2>${subject}</h2>
    <table cellpadding="8" cellspacing="0" style="border-collapse:collapse">
      ${fields.map(([label, value]) => `<tr><th align="left" style="border:1px solid #ddd">${escapeHtml(label)}</th><td style="border:1px solid #ddd">${escapeHtml(value || "Not provided")}</td></tr>`).join("")}
    </table>
    <p><a href="https://www.theparkingspace.in/admin/${isTicket ? "support-tickets" : "users"}">Open TheParkingSpace admin</a></p>
  </div>`;

  try {
    const info = await transporter.sendMail({
      from: '"TheParkingSpace Support" <support@theparkingspace.in>',
      to: "support@theparkingspace.in",
      subject,
      text: fields.map(([label, value]) => `${label}: ${String(value || "Not provided")}`).join("\n"),
      html,
    });
    console.log("Admin email sent", { type, messageId: info.messageId });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Admin email delivery failed", error);
    return new Response("Email delivery failed", { status: 502 });
  }
});
