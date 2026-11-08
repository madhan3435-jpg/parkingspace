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

// Owner contact details must never reach a public listing — strip them
// from anything the owner typed before the model sees it.
function redact(text: string) {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[contact hidden]")
    .replace(/(\+?\d[\d\s\-.]{8,}\d)/g, "[contact hidden]")
    .replace(/(phone|call|whatsapp|contact|number)\s*[:=is]*\s*\S+/gi, "$1 [hidden]");
}

const INSTRUCTIONS = `You write listing descriptions for TheParkingSpace, an Indian parking booking app (prices in ₹).
You receive the facts an owner entered about their parking space. Write ONE clear, compelling description of 2-3 sentences (under 70 words) that helps a driver choose it.
Rules:
- Use ONLY the facts provided. Never invent features, landmarks, distances, guarantees or timings that aren't in the input.
- Work in the selling points naturally: covered parking, CCTV, EV charging, vehicle types, ₹ rates, hours, parking type (mall/hotel/mall etc.) and the area or landmark.
- Friendly, confident tone, written for drivers. Indian English.
- Plain text only: no headings, no markdown, no emoji, no bullet points.
- Never include phone numbers, emails or any contact details, even if the owner typed one.
- Output only the description text, nothing else.`;

const clean = (value: unknown, min: number, max: number) =>
  typeof value === "string" && value.trim().length >= min && value.length <= max ? value.trim() : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = await req.json();

    const name = clean(body?.name, 1, 120);
    const address = clean(body?.address, 1, 300);
    const city = clean(body?.city, 0, 100) ?? "";
    const notes = clean(body?.notes, 1, 400);
    if (!name && !address) {
      return json({ error: "Add a title or address first, then tap Write with AI." }, 400);
    }

    const parkingType = clean(body?.parkingType, 0, 40) ?? "";
    const vehicleType = clean(body?.vehicleType, 0, 20) ?? "";
    const covered = body?.covered === true;
    const cctv = body?.cctv === true;
    const ev = body?.ev === true;
    const slots = Number.isInteger(body?.slots) ? Number(body.slots) : null;
    const hours =
      clean(body?.hoursStart, 1, 10) && clean(body?.hoursEnd, 1, 10)
        ? `${clean(body.hoursStart, 1, 10)}–${clean(body.hoursEnd, 1, 10)}`
        : null;
    const rates: string[] = [];
    for (const [key, label] of [
      ["hourly", "general"],
      ["car", "car"],
      ["bike", "bike"],
      ["heavy", "heavy vehicle"],
    ] as const) {
      const rate = Number(body?.[key]);
      if (Number.isFinite(rate) && rate > 0) rates.push(`${label} ₹${rate}/hr`);
    }

    const prompt = [
      name ? `Title: ${name}` : null,
      `Address: ${address}${city ? `, ${city}` : ""}`,
      parkingType ? `Parking type: ${parkingType}` : null,
      vehicleType ? `Vehicles accepted: ${vehicleType}` : null,
      slots ? `Total slots: ${slots}` : null,
      hours ? `Open: ${hours}` : null,
      rates.length ? `Rates: ${rates.join(", ")}` : null,
      `Covered: ${covered ? "yes" : "no"} | CCTV: ${cctv ? "yes" : "no"} | EV charging: ${ev ? "yes" : "no"}`,
      notes ? `Owner's own words (may be messy, still respect privacy rules): ${redact(notes)}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return json({ error: "The writing assistant is not configured." }, 500);

    const provider = createOpenAI({
      baseURL: "https://ai.gateway.lovable.dev/v1",
      apiKey,
      headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    });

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
    const description = text.trim();
    if (!description) return json({ error: "The assistant couldn't write a description. Please try again." }, 502);
    return json({ description });
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 429) return json({ error: "Too many requests. Please wait a minute and try again." }, 429);
    if (status === 402) return json({ error: "The writing assistant is temporarily unavailable." }, 402);
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
