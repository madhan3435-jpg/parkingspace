import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Verification service is not configured" }, 500);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: { action?: string; token?: string };
  try { body = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }

  if (body.action === "send") {
    const authHeader = req.headers.get("Authorization") || "";
    const accessToken = authHeader.replace(/^Bearer\s+/i, "");
    if (!accessToken) return json({ error: "Please sign in again" }, 401);
    const authClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${accessToken}` } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !authData.user) return json({ error: "Please sign in again" }, 401);
    const currentEmail = authData.user.email?.trim().toLowerCase() || "";
    const isPhoneLogin = currentEmail.endsWith("@phone.theparkingspace.in") || currentEmail.endsWith("@phone.theparkingspace.invalid");
    const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const email = isPhoneLogin ? requestedEmail : (requestedEmail || currentEmail);
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith("@phone.theparkingspace.in") || email.endsWith("@phone.theparkingspace.invalid")) {
      return json({ error: "Enter a valid email address to verify" }, 400);
    }
    if (!isPhoneLogin && email !== currentEmail) {
      return json({ error: "Please use the email address currently linked to your account" }, 400);
    }

    // Never let an email already attached to another Auth identity be claimed by this account.
    const { data: existingEmailUser, error: existingEmailLookupError } = await admin.auth.admin.getUserByEmail(email);
    if (existingEmailLookupError) {
      console.error("Could not check email ownership", existingEmailLookupError.message);
      return json({ error: "Could not validate this email address. Please try again." }, 503);
    }
    if (existingEmailUser.user && existingEmailUser.user.id !== authData.user.id) {
      return json({ error: "This email is already linked to another TPS account. Sign in to that account or contact support." }, 409);
    }
    const { data: existingProfile, error: profileLookupError } = await admin.from("profiles")
      .select("user_id").ilike("email", email).neq("user_id", authData.user.id).limit(1).maybeSingle();
    if (profileLookupError) {
      console.error("Could not check profile email ownership", profileLookupError.message);
      return json({ error: "Could not validate this email address. Please try again." }, 503);
    }
    if (existingProfile) {
      return json({ error: "This email is already used on another TPS profile." }, 409);
    }

    const { data: recent } = await admin.from("email_verification_tokens")
      .select("created_at").eq("user_id", authData.user.id).is("used_at", null)
      .gt("created_at", new Date(Date.now() - 60_000).toISOString()).limit(1);
    if (recent?.length) return json({ error: "Please wait a minute before requesting another verification email" }, 429);

    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    const tokenHash = await sha256(token);
    const { error: insertError } = await admin.from("email_verification_tokens").insert({
      user_id: authData.user.id, email, token_hash: tokenHash,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
    if (insertError) {
      console.error("Could not create email verification token", insertError.message);
      return json({ error: "Could not prepare the verification email" }, 500);
    }

    const host = Deno.env.get("SMTP_HOST");
    const port = Number(Deno.env.get("SMTP_PORT") || "465");
    const user = Deno.env.get("SMTP_USER");
    const pass = Deno.env.get("SMTP_PASS");
    if (!host || !user || !pass || !Number.isFinite(port)) return json({ error: "Email delivery is not configured" }, 500);

    const link = `https://www.theparkingspace.in/email-verification?token=${encodeURIComponent(token)}`;
    const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
    try {
      await transporter.sendMail({
        from: { name: "TheParkingSpace", address: user },
        to: email,
        subject: "Verify your email – The Parking Space",
        text: `Please verify your email address for The Parking Space by opening this link: ${link}\n\nThis link expires in 24 hours. If you did not request this, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033"><h2>Verify your email address</h2><p>You requested optional email verification for your The Parking Space account.</p><p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#166534;color:white;text-decoration:none;border-radius:8px">Verify email</a></p><p>This link expires in 24 hours and can only be used once.</p><p style="color:#64748b;font-size:13px">If you did not request this, you can safely ignore this email.</p></div>`,
      });
      return json({ ok: true });
    } catch (e) {
      console.error("Verification email delivery failed", e instanceof Error ? e.message : "unknown");
      return json({ error: "Email could not be sent. Please try again later." }, 502);
    } finally { try { transporter.close(); } catch { /* no-op */ } }
  }

  if (body.action === "verify") {
    const token = body.token?.trim();
    if (!token || token.length < 30 || token.length > 200) return json({ error: "This verification link is invalid" }, 400);
    const tokenHash = await sha256(token);
    const { data: row, error: lookupError } = await admin.from("email_verification_tokens")
      .select("id,user_id,email,expires_at,used_at")
      .eq("token_hash", tokenHash).maybeSingle();
    if (lookupError || !row) return json({ error: "This verification link is invalid or has expired" }, 400);
    if (row.used_at) return json({ error: "This verification link has already been used" }, 400);
    if (new Date(row.expires_at).getTime() <= Date.now()) return json({ error: "This verification link has expired. Request a new one from your profile." }, 400);

    const { data: authUser, error: userError } = await admin.auth.admin.getUserById(row.user_id);
    const currentEmail = authUser.user?.email?.trim().toLowerCase() || "";
    const isPhoneLogin = currentEmail.endsWith("@phone.theparkingspace.in") || currentEmail.endsWith("@phone.theparkingspace.invalid");
    if (userError || (!isPhoneLogin && currentEmail !== row.email)) {
      return json({ error: "The account email has changed. Please request a new verification link." }, 400);
    }
    // Re-check at redemption time to prevent races and email reassignment.
    const { data: emailOwner, error: emailOwnerError } = await admin.auth.admin.getUserByEmail(row.email);
    if (emailOwnerError) return json({ error: "Could not validate email ownership. Please contact support." }, 503);
    if (emailOwner.user && emailOwner.user.id !== row.user_id) {
      return json({ error: "This email is already linked to another TPS account." }, 409);
    }
    const { data: existingProfile, error: profileLookupError } = await admin.from("profiles")
      .select("user_id").ilike("email", row.email).neq("user_id", row.user_id).limit(1).maybeSingle();
    if (profileLookupError) return json({ error: "Could not validate email ownership. Please contact support." }, 503);
    if (existingProfile) return json({ error: "This email is already used on another TPS profile." }, 409);

    const { data: claimed, error: claimError } = await admin.from("email_verification_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("id", row.id).is("used_at", null).gt("expires_at", new Date().toISOString())
      .select("id").maybeSingle();
    if (claimError || !claimed) return json({ error: "This verification link has already been used or expired" }, 400);

    // Keep phone-based Auth identity unchanged. The verified contact email lives on
    // the profile record, avoiding Auth email-change throttles and preserving mobile sign-in.

    const { error: profileError } = await admin.from("profiles")
      .update({ email: row.email, email_verified: true, email_verified_at: new Date().toISOString() })
      .eq("user_id", row.user_id);
    if (profileError) {
      console.error("Could not update verified profile", profileError.message);
      return json({ error: "Your email could not be marked verified. Please contact support." }, 500);
    }
    await admin.from("email_verification_tokens").update({ used_at: new Date().toISOString() })
      .eq("user_id", row.user_id).is("used_at", null);
    return json({ ok: true, email: row.email });
  }

  return json({ error: "Unknown action" }, 400);
});
