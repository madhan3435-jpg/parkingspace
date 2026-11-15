import { askClaude, AiError, cors, json, tooMany } from "../_shared/claude.ts";

// Remove anything that looks like a password before it reaches the model.
export function redact(text: string) {
  return text
    .replace(/(pass(word|code|wd)?|pwd)\s*[:=is]*\s*\S+/gi, "$1 [hidden]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]");
}

const INSTRUCTIONS = `You help people who can't sign up or sign in to TheParkingSpace, a parking booking app.
Account facts: people sign up with a mobile number and a password, and an email is optional. Someone who gave an email logs in with that email; someone who gave only a mobile number logs in with that number. Passwords need at least 6 characters. An email or a mobile number can only be registered once. A forgotten password is reset by an emailed link; a mobile-only account has to write to support for a reset.
Explain in plain, friendly language (no jargon) the most likely causes and 2-4 short numbered steps to fix it. Under 150 words.
Never ask for or repeat a password. If the issue isn't fixable by the user, suggest emailing support@theparkingspace.in.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (tooMany(req, 4)) return json({ error: "Too many requests. Please wait a minute and try again." }, 429);
  try {
    const { description, errorMessage, action } = await req.json();
    if (typeof description !== "string" || description.trim().length < 5 || description.length > 1000) {
      return json({ error: "Please describe the problem in 5–1000 characters." }, 400);
    }

    const prompt = [
      `What they were doing: ${action === "login" ? "signing in" : "signing up"}`,
      errorMessage ? `Error shown: ${redact(String(errorMessage).slice(0, 300))}` : "",
      `Their description: ${redact(description)}`,
    ].filter(Boolean).join("\n");

    const text = await askClaude(INSTRUCTIONS, prompt, 600, req.signal);
    if (!text.trim()) return json({ error: "The assistant couldn't answer. Please contact support." }, 502);
    return json({ answer: text });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Something went wrong. Please try again or email support@theparkingspace.in." }, 500);
  }
});
