import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@^9";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const mailPassword = Deno.env.get("ZOHO_APP_PASSWORD");
const mailUser = "support@theparkingspace.in";
const transporter = nodemailer.createTransport({
  host: "smtppro.zoho.in",
  port: 587,
  secure: false,
  requireTLS: true,
  auth: { user: mailUser, pass: mailPassword },
});

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}

async function sendOwnerEmail(subject: string, text: string, html: string) {
  if (!mailPassword) throw new Error("ZOHO_APP_PASSWORD secret is missing");
  await transporter.sendMail({
    from: '"TheParkingSpace Support" <support@theparkingspace.in>',
    to: "support@theparkingspace.in",
    subject,
    text,
    html,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    if (body?.event === "signup") {
      // Public endpoint because email confirmation may mean the new user has no session yet.
      // Verify the user exists in Auth and was created very recently; never trust client-supplied details.
      const userId = typeof body.userId === "string" ? body.userId : "";
      if (!userId || userId.length > 80) return json({ error: "Invalid signup event" }, 400);

      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error || !data.user) return json({ error: "Signup could not be verified" }, 403);
      const newUser = data.user;
      const createdAt = Date.parse(newUser.created_at);
      if (!Number.isFinite(createdAt) || Date.now() - createdAt > 15 * 60 * 1000 || createdAt > Date.now() + 60_000) {
        return json({ error: "Signup event is no longer eligible" }, 403);
      }
      if (newUser.app_metadata?.owner_signup_email_sent_at) return json({ ok: true, alreadySent: true });

      const name = String(newUser.user_metadata?.full_name ?? "Not provided").slice(0, 120);
      const email = newUser.email ?? "Not provided";
      const phone = String(newUser.user_metadata?.phone ?? "Not provided").slice(0, 40);
      const text = [
        "A new customer signed up for TheParkingSpace.",
        "",
        `Name: ${name}`,
        `Email: ${email}`,
        `Phone: ${phone}`,
        `User ID: ${newUser.id}`,
        `Created: ${newUser.created_at}`,
      ].join("\n");
      await sendOwnerEmail("New customer signup - TheParkingSpace", text,
        `<h2>New customer signup</h2><p><b>Name:</b> ${escapeHtml(name)}</p><p><b>Email:</b> ${escapeHtml(email)}</p><p><b>Phone:</b> ${escapeHtml(phone)}</p><p><b>User ID:</b> ${escapeHtml(newUser.id)}</p><p><b>Created:</b> ${escapeHtml(newUser.created_at)}</p>`);

      const { error: updateError } = await admin.auth.admin.updateUserById(newUser.id, {
        app_metadata: { ...newUser.app_metadata, owner_signup_email_sent_at: new Date().toISOString() },
      });
      if (updateError) console.error("Could not mark signup email as sent:", updateError.message);
      return json({ ok: true });
    }

    if (body?.event === "support_ticket") {
      const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) return json({ error: "Please log in" }, 401);
      const { data: authData, error: authError } = await admin.auth.getUser(token);
      if (authError || !authData.user) return json({ error: "Invalid login session" }, 401);

      const ticketId = typeof body.ticketId === "string" ? body.ticketId : "";
      if (!ticketId || ticketId.length > 80) return json({ error: "Invalid ticket" }, 400);
      const { data: ticket, error: ticketError } = await admin
        .from("support_tickets")
        .select("id, user_id, subject, description, status, priority, created_at")
        .eq("id", ticketId)
        .eq("user_id", authData.user.id)
        .maybeSingle();
      if (ticketError || !ticket) return json({ error: "Ticket not found" }, 404);

      const profileResult = await admin.from("profiles")
        .select("full_name, email, phone")
        .eq("user_id", authData.user.id)
        .maybeSingle();
      const profile = profileResult.data;
      const subject = String(ticket.subject ?? "No subject").slice(0, 180);
      const description = String(ticket.description ?? "").slice(0, 5000);
      const customerName = profile?.full_name ?? authData.user.user_metadata?.full_name ?? "Not provided";
      const customerEmail = authData.user.email ?? profile?.email ?? "Not provided";
      const customerPhone = profile?.phone ?? "Not provided";
      const text = [
        "A customer submitted a support ticket.",
        "",
        `Ticket ID: ${ticket.id}`,
        `Customer: ${customerName}`,
        `Email: ${customerEmail}`,
        `Phone: ${customerPhone}`,
        `Subject: ${subject}`,
        "",
        description,
        "",
        `Status: ${ticket.status}`,
        `Priority: ${ticket.priority}`,
      ].join("\n");
      await sendOwnerEmail(`New support ticket: ${subject}`, text,
        `<h2>New support ticket</h2><p><b>Ticket ID:</b> ${escapeHtml(ticket.id)}</p><p><b>Customer:</b> ${escapeHtml(customerName)}</p><p><b>Email:</b> ${escapeHtml(customerEmail)}</p><p><b>Phone:</b> ${escapeHtml(customerPhone)}</p><p><b>Subject:</b> ${escapeHtml(subject)}</p><p><b>Description:</b></p><p>${escapeHtml(description).replace(/\n/g, "<br>")}</p><p><b>Status:</b> ${escapeHtml(ticket.status)} · <b>Priority:</b> ${escapeHtml(ticket.priority)}</p>`);
      return json({ ok: true });
    }

    return json({ error: "Unknown notification event" }, 400);
  } catch (error) {
    console.error("Owner notification failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "Email notification could not be sent" }, 500);
  }
});
