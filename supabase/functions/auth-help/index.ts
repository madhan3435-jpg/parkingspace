import { createOpenAI } from "npm:@ai-sdk/openai";
import { streamText } from "npm:ai";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-lovable-aig-run-id",
  "Access-Control-Expose-Headers": "X-Lovable-AIG-Run-ID",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Remove anything that looks like a password before it reaches the model.
export function redact(text: string) {
  return text
    .replace(/(pass(word|code|wd)?|pwd)\s*[:=is]*\s*\S+/gi, "$1 [hidden]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]");
}

const INSTRUCTIONS = `You help people who can't sign up or sign in to TheParkingSpace, a parking booking app.
Account facts: email + password accounts; passwords need at least 6 characters; a new account must confirm its email via the link sent before signing in; an email can only be registered once.
Explain in plain, friendly language (no jargon) the most likely causes and 2-4 short numbered steps to fix it. Under 150 words.
Never ask for or repeat a password. If the issue isn't fixable by the user, suggest emailing support@parkingspace.com.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const { description, errorMessage, action } = await req.json();
    if (typeof description !== "string" || description.trim().length < 5 || description.length > 1000) {
      return json({ error: "Please describe the problem in 5–1000 characters." }, 400);
    }
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return json({ error: "Assistant is not configured." }, 500);

    const provider = createOpenAI({
      baseURL: "https://ai.gateway.lovable.dev/v1",
      apiKey,
      headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    });

    const prompt = [
      `What they were doing: ${action === "login" ? "signing in" : "signing up"}`,
      errorMessage ? `Error shown: ${redact(String(errorMessage).slice(0, 300))}` : "",
      `Their description: ${redact(description)}`,
    ].filter(Boolean).join("\n");

    const result = streamText({
      model: provider.responses("openai/gpt-6-astra"),
      system: INSTRUCTIONS,
      messages: [{ role: "user", content: prompt }],
      abortSignal: req.signal,
      providerOptions: {
        openai: {
          store: false,
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          include: ["reasoning.encrypted_content"],
        },
      },
    });
    const text = await result.text;
    if (!text.trim()) return json({ error: "The assistant couldn't answer. Please contact support." }, 502);
    return json({ answer: text });
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 429) return json({ error: "Too many requests. Please wait a minute and try again." }, 429);
    if (status === 402) return json({ error: "The help assistant is temporarily unavailable." }, 402);
    console.error(e);
    return json({ error: "Something went wrong. Please try again or email support@parkingspace.com." }, 500);
  }
});
