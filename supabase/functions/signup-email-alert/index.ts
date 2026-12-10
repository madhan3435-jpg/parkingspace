import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import nodemailer from "npm:nodemailer@6.9.16";

const corsHeaders = { "Content-Type": "application/json" };

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("SIGNUP_WEBHOOK_SECRET");
  const supplied = req.headers.get("x-signup-secret");
  if (!expected || !supplied || supplied.length !== expected.length) return new Response("Unauthorized", { status: 401 });
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  if (diff !== 0) return new Response("Unauthorized", { status: 401 });

  const host = Deno.env.get("SMTP_HOST");
  const port = Number(Deno.env.get("SMTP_PORT") || "465");
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASS");
  const to = Deno.env.get("NOTIFICATION_EMAIL");
  if (!host || !user || !pass || !to || !Number.isFinite(port)) {
    console.error("Daily signup report email configuration is incomplete");
    return new Response("Email service is not configured", { status: 500 });
  }

  let payload: { window_start?: string; window_end?: string; signups?: Array<{ full_name?: string | null; email?: string | null; phone_masked?: string | null; created_at?: string | null }> };
  try { payload = await req.json(); } catch { return new Response("Invalid JSON", { status: 400 }); }
  if (!Array.isArray(payload.signups)) return new Response("Missing signups", { status: 400 });
  const signups = payload.signups;
  const esc = (v: unknown) => String(v ?? "Not provided").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]!));
  const fmt = (v?: string | null) => v ? new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "Not provided";
  const rows = signups.map((s, i) => `<tr><td style="padding:10px;border-bottom:1px solid #eee">${i+1}</td><td style="padding:10px;border-bottom:1px solid #eee">${esc(s.full_name || "Not provided")}</td><td style="padding:10px;border-bottom:1px solid #eee">${esc(s.email || "Not provided")}</td><td style="padding:10px;border-bottom:1px solid #eee">${esc(s.phone_masked || "Not provided")}</td><td style="padding:10px;border-bottom:1px solid #eee">${esc(fmt(s.created_at))}</td></tr>`).join("");
  const start = fmt(payload.window_start);
  const end = fmt(payload.window_end);
  const html = `<div style="font-family:Arial,sans-serif;color:#222;max-width:800px"><h2>The Parking Space – Daily Signup Report</h2><p><b>${signups.length}</b> new signup(s) in the last 24 hours.</p><p style="color:#666">Period: ${esc(start)} to ${esc(end)} (IST)</p>${signups.length ? `<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr style="background:#f5f5f5;text-align:left"><th style="padding:10px">#</th><th style="padding:10px">Name</th><th style="padding:10px">Email</th><th style="padding:10px">Phone (masked)</th><th style="padding:10px">Signup time</th></tr></thead><tbody>${rows}</tbody></table>` : "<p>No new signups in this period.</p>"}</div>`;
  const textBody = [
    "The Parking Space – Daily Signup Report",
    `${signups.length} new signup(s) in the last 24 hours.`,
    `Period: ${start} to ${end} (IST)`,
    "",
    ...signups.map((s, i) => `${i+1}. ${s.full_name || "Not provided"} | ${s.email || "Not provided"} | ${s.phone_masked || "Not provided"} | ${fmt(s.created_at)}`)
  ].join("\n");

  const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
  try {
    await transporter.sendMail({ from: { name: "The Parking Space", address: user }, to, subject: `Daily signup report – ${signups.length} new signup(s)`, text: textBody, html });
    return Response.json({ ok: true, count: signups.length }, { headers: corsHeaders });
  } catch (error) {
    console.error("Daily signup report delivery failed:", error instanceof Error ? error.message : "unknown error");
    return new Response("Email delivery failed", { status: 502 });
  } finally { try { transporter.close(); } catch { /* no-op */ } }
});