import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const sha256 = async (value: string) => {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Signup service is not configured" }, 500);

  let body: { email?: string; password?: string; fullName?: string; phone?: string; city?: string; state?: string };
  try { body = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";
  const fullName = body.fullName?.trim() || "";
  const phone = body.phone?.trim() || "";
  const city = body.city?.trim().replace(/\s+/g, " ") || "";
  const state = body.state?.trim().replace(/\s+/g, " ") || "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address or use mobile-number signup" }, 400);
  if (password.length < 6 || password.length > 128) return json({ error: "Password must be between 6 and 128 characters" }, 400);
  if (fullName.length < 2 || fullName.length > 100) return json({ error: "Please enter your full name" }, 400);
  if (!/^\+?[0-9]{10,13}$/.test(phone.replace(/[\s()-]/g, ""))) return json({ error: "Enter a valid mobile number" }, 400);
  if (city.length < 2 || city.length > 100) return json({ error: "Enter a valid city (2–100 characters)" }, 400);
  if (state.length < 2 || state.length > 100) return json({ error: "Enter a valid state (2–100 characters)" }, 400);

  // Supabase Edge Functions are fronted by Cloudflare. Use the proxy-generated
  // client IP, not X-Forwarded-For, which can contain client-supplied values.
  const clientIp = req.headers.get("cf-connecting-ip")?.trim();
  if (!clientIp || clientIp.length > 64 || clientIp.includes(",") || /\s/.test(clientIp)) {
    console.error("Signup rate check unavailable: trusted client IP header missing or invalid");
    return json({ error: "Signup is temporarily unavailable. Please try again later." }, 503);
  }
  const ipHash = await sha256(clientIp + serviceKey);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: allowed, error: rateError } = await admin.rpc("allow_tps_signup", { _ip_hash: ipHash });
  if (rateError) {
    console.error("Signup rate check failed", rateError.message);
    return json({ error: "Signup is temporarily unavailable. Please try again later." }, 503);
  }
  if (!allowed) return json({ error: "Too many signup attempts from this network. Please try again in an hour." }, 429);

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, phone, city, state },
  });
  if (error || !data.user) {
    const message = error?.message || "Account could not be created";
    const duplicate = /duplicate|unique constraint|already|registered|exists/i.test(message);
    return json({ error: duplicate ? "An account with this email or mobile number already exists. Please log in instead." : message }, duplicate ? 409 : 400);
  }

  return json({ ok: true, userId: data.user.id });
});
