// Shared helper: calls the Anthropic (Claude) API from Supabase Edge Functions.
// The API key is stored as a Supabase secret (ANTHROPIC_API_KEY), never in the app.

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/**
 * A simple brake: at most `max` calls per `windowMs` from one caller.
 * Kept in memory, so it resets when the function restarts. It stops someone
 * from running up the bill with a loop; it is not a hard wall.
 */
const hits = new Map<string, number[]>();
export function tooMany(req: Request, max = 8, windowMs = 60_000): boolean {
  const who = callerId(req) ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  const recent = (hits.get(who) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(who, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

/**
 * The account id of a logged-in caller, or null for a visitor.
 * Supabase has already checked the token's signature before the function runs
 * (keep "Verify JWT" on for these functions), so here we only read it.
 */
export function callerId(req: Request): string | null {
  try {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const part = token.split(".")[1];
    if (!part) return null;
    const payload = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return payload?.role === "authenticated" && typeof payload?.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export class AiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Sends one prompt to Claude and returns the text reply. */
export async function askClaude(system: string, prompt: string, maxTokens = 600, signal?: AbortSignal): Promise<string> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new AiError("The assistant is not configured.", 500);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-haiku-5-5",
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    console.error("Claude API error", res.status, await res.text().catch(() => ""));
    if (res.status === 429) throw new AiError("Too many requests. Please wait a minute and try again.", 429);
    throw new AiError("The assistant is temporarily unavailable.", 502);
  }

  const data = await res.json();
  return (data?.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("")
    .trim();
}
