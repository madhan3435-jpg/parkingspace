import { askClaude, AiError, callerId, cors, json, tooMany } from "../_shared/claude.ts";

const INSTRUCTIONS = `You are the parking concierge for TheParkingSpace, an Indian parking booking app (prices in ₹ / Indian Rupees).
You receive a driver's destination, schedule and needs, plus a list of AVAILABLE parking spaces pulled from live data (the list may be empty).
Recommend the best-fitting spaces FROM THE LIST ONLY — never invent a space that isn't there.
For each pick (at most 3, in order of fit) give on its own line: name, short area, the price exactly as given (₹ for 30 days, or ₹ per hour), available slots, and one short reason why it fits (distance, covered/open, EV, CCTV, timing fit).
If nothing in the list fits, say so plainly and suggest what to change (different city, filters, or timing). If a stated need can't be verified from the data, say you can't confirm it.
Plain, friendly language, no jargon. Under 180 words.`;

function clean(value: unknown, min: number, max: number) {
  return typeof value === "string" && value.trim().length >= min && value.length <= max ? value.trim() : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (!callerId(req)) return json({ error: "Please log in to use the assistant." }, 401);
  if (tooMany(req)) return json({ error: "Too many requests. Please wait a minute and try again." }, 429);
  try {
    const body = await req.json();
    const destination = clean(body?.destination, 3, 200);
    const schedule = clean(body?.schedule, 1, 200);
    const needs = body?.needs == null || body?.needs === "" ? "" : clean(body?.needs, 1, 300);
    if (!destination || !schedule || needs === null) {
      return json({ error: "Please describe your destination and schedule (needs are optional)." }, 400);
    }
    // deno-lint-ignore no-explicit-any
    const rawCandidates: any[] = Array.isArray(body?.candidates) ? body.candidates.slice(0, 40) : [];
    const candidates = rawCandidates
      .map((c) => {
        const name = clean(c?.name, 1, 120);
        const area = clean(c?.area, 0, 160) ?? "";
        if (!name) return null;
        return {
          name,
          area,
          rate: Number.isFinite(c?.rate) ? Number(c.rate) : null,
          monthly: Number.isFinite(c?.monthly) && Number(c.monthly) > 0 ? Number(c.monthly) : null,
          slots: Number.isInteger(c?.slots) ? Number(c.slots) : null,
          type: clean(c?.type, 0, 40) ?? "",
          covered: c?.covered === true,
          ev: c?.ev === true,
          cctv: c?.cctv === true,
          distance: Number.isFinite(c?.distance) ? Number(c.distance) : null,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);
    if (candidates.length === 0) {
      return json({ error: "No parking spots are loaded right now. Pick a city or enable Nearby, then try again." }, 400);
    }

    const prompt = [
      `Destination: ${destination}`,
      `Schedule: ${schedule}`,
      needs ? `Needs: ${needs}` : "Needs: not specified",
      "Available spaces:",
      ...candidates.map((c) =>
        `- ${c.name} | ${c.area} | ${c.monthly ? `₹${c.monthly} for 30 days` : `₹${c.rate ?? "?"}/hr`} | ${c.slots ?? "?"} slots | ${c.type || "type n/a"} | covered: ${c.covered} | EV: ${c.ev} | CCTV: ${c.cctv}${c.distance != null ? ` | ~${c.distance.toFixed(1)} km away` : ""}`
      ),
    ].join("\n");

    const text = await askClaude(INSTRUCTIONS, prompt, 600, req.signal);
    if (!text.trim()) return json({ error: "The assistant couldn't answer. Please try again." }, 502);
    return json({ answer: text });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
