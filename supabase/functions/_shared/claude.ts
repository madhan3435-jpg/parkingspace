// Shared helper: calls the Anthropic (Claude) API from Supabase Edge Functions.
// The API key is stored as a Supabase secret (ANTHROPIC_API_KEY), never in the app.

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
