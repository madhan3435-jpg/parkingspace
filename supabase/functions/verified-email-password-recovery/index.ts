import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const response = () => new Response(JSON.stringify({
  ok: true,
  message: "If this address is eligible for account recovery, instructions will be sent."
}), { status: 200, headers: cors });
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !anonKey) return response();

  let body: { email?: string };
  try { body = await req.json(); } catch { return response(); }
  const email = body.email?.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response();

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let matchedUser: { id: string; email?: string } | null = null;

  // Auth Admin has no email lookup endpoint; page through users without exposing results.
  for (let page = 1; page <= 10 && !matchedUser; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) break;
    matchedUser = data.users.find((u) => u.email?.trim().toLowerCase() === email) ?? null;
    if (data.users.length < 1000) break;
  }

  if (!matchedUser || !matchedUser.email || matchedUser.email.toLowerCase().endsWith("@phone.theparkingspace.in")) return response();

  // Only the currently confirmed Auth email with TPS's verification flag is eligible.
  const { data: profile } = await admin.from("profiles")
    .select("email, email_verified")
    .eq("user_id", matchedUser.id)
    .maybeSingle();
  if (!profile?.email_verified || profile.email?.trim().toLowerCase() !== email) return response();

  // One recovery email per account per minute. Table is service-role-only.
  const { data: recent } = await admin.from("password_reset_requests")
    .select("id")
    .eq("user_id", matchedUser.id)
    .gt("requested_at", new Date(Date.now() - 60_000).toISOString())
    .limit(1);
  if (recent?.length) return response();

  const { error: throttleError } = await admin.from("password_reset_requests")
    .insert({ user_id: matchedUser.id });
  if (throttleError) {
    console.error("Password recovery throttle insert failed");
    return response();
  }

  const redirectTo = "https://www.theparkingspace.in/reset-password";
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo },
  });
  const actionLink = linkData?.properties?.action_link;
  if (linkError || !actionLink) {
    console.error("Could not generate password recovery link");
    return response();
  }

  const host = Deno.env.get("SMTP_HOST");
  const port = Number(Deno.env.get("SMTP_PORT") || "465");
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  if (!host || !smtpUser || !smtpPass || !Number.isFinite(port)) {
    console.error("Password recovery SMTP is not configured");
    return response();
  }

  const safeEmail = escapeHtml(email);
  const transporter = nodemailer.createTransport({
    host, port, secure: port === 465, auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  try {
    await transporter.sendMail({
      from: { name: "TheParkingSpace", address: smtpUser },
      to: email,
      subject: "Reset your TheParkingSpace password",
      text: `We received a request to reset the password for your TheParkingSpace account. Open this link to choose a new password: ${actionLink}\n\nIf you did not request this, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033"><h2>Reset your password</h2><p>We received a request to reset the password for your TheParkingSpace account (${safeEmail}).</p><p><a href="${actionLink}" style="display:inline-block;padding:12px 20px;background:#0866e9;color:white;text-decoration:none;border-radius:8px">Create a new password</a></p><p style="color:#64748b;font-size:13px">If you did not request this, you can safely ignore this email.</p></div>`,
    });
  } catch (e) {
    console.error("Password recovery email delivery failed", e instanceof Error ? e.message : "unknown");
  } finally {
    try { transporter.close(); } catch { /* no-op */ }
  }

  return response();
});
