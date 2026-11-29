import { supabase } from "@/integrations/supabase/client";

/**
 * Calls a database function that isn't in the generated types yet
 * (types.ts was generated before these functions existed).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const rpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);

/** Booking cleanup runs through the database scheduler; clients must not invoke the global system routine. */
export const tidyExpiredBookings = () => Promise.resolve();
