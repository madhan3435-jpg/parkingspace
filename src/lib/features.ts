/**
 * AI helpers ("Write with AI", "AI match", sign-in help) need the Supabase
 * edge functions deployed with an ANTHROPIC_API_KEY secret.
 * Turn them on by adding VITE_ENABLE_AI=true in Vercel → Settings → Environment Variables.
 */
export const AI_ENABLED = import.meta.env.VITE_ENABLE_AI === "true";
