import { rpc } from "@/lib/rpc";

/** The latest "more time" request on a booking. */
export interface Extension {
  id: string;
  booking_id: string;
  extra_minutes: number;
  /** What the Space Seeker pays for it (monthly only; 0 for hourly) */
  total: number;
  status: "pending" | "approved" | "declined" | "expired";
  new_end_time: string | null;
  requested_at: string;
  decided_at: string | null;
  paid_at: string | null;
}

export type ExtensionMap = Record<string, Extension>;

/** Latest request for each of my bookings, as Space Seeker or Space Provider. */
export const fetchExtensions = async (): Promise<ExtensionMap> => {
  const { data, error } = await rpc("get_my_extensions");
  if (error || !data) return {};
  return Object.fromEntries((data as Extension[]).map((e) => [e.booking_id, { ...e, total: Number(e.total) }]));
};

/** Approved, has a price, and the Space Provider hasn't tapped "Got the money" yet */
export const extensionUnpaid = (e?: Extension | null) =>
  !!e && e.status === "approved" && e.total > 0 && !e.paid_at;

/** "1 hour more" / "30 more days" */
export const extensionMore = (minutes: number) =>
  minutes >= 1440 ? `${Math.round(minutes / 1440)} more days` : `${extensionLabel(minutes)} more`;

/** 30 → "30 min", 60 → "1 hour", 90 → "1 h 30 min", 43200 → "30 days" */
export const extensionLabel = (minutes: number) => {
  if (minutes >= 1440) return `${Math.round(minutes / 1440)} days`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  if (!m) return `${h} hour${h > 1 ? "s" : ""}`;
  return `${h} h ${m} min`;
};
