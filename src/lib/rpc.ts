import { supabase } from "@/integrations/supabase/client";

/**
 * Calls a database function that isn't in the generated types yet
 * (types.ts was generated before these functions existed).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const rpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);

/** Marks bookings whose time has passed as completed/cancelled (safe to call any time). */
export const tidyExpiredBookings = () => rpc("finish_expired_bookings").then(() => undefined, () => undefined);
