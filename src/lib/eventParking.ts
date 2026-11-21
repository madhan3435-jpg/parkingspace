import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";

/**
 * Event parking (update 27): parking the traffic police arrange for a
 * festival or an event, for a few days only. The admin types it in from
 * the police advisory. After the last day the app says it is over.
 */
export interface EventGroup {
  /** "Coming from Mirchowk". Empty when the advisory does not split by direction. */
  from: string;
  places: string[];
}

export interface ParkingSite { name: string; area?: string; address?: string; maps_link?: string; capacity?: number | null; vehicle_types?: string[]; instructions?: string; }\n\nexport interface EventParking {
  id: string;
  title: string;
  city: string;
  area: string | null;
  /** yyyy-mm-dd, Indian dates */
  starts_on: string;
  ends_on: string;
  source: string | null;
  note: string | null;
  groups: EventGroup[];
  is_hidden: boolean;
  verified_partner_name: string | null;
  verified_by_founder: boolean;
  maps_link: string | null;
  vehicle_types: string[];\n  parking_sites?: ParkingSite[];
}

/** How long a finished event stays visible to people, marked as over */
export const PAST_DAYS = 30;
/** How many days before the first day people start seeing it */
export const LEAD_DAYS = 2;

/** Today's date in India as yyyy-mm-dd */
export const indiaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const addDays = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export type EventState = "coming" | "soon" | "live" | "past" | "gone";

/**
 * coming: more than 2 days away (admins only) · soon: starts within 2 days ·
 * live: on now · past: over, still shown for 30 days · gone: no longer shown
 */
export const eventState = (e: Pick<EventParking, "starts_on" | "ends_on">, today = indiaToday()): EventState => {
  if (today > addDays(e.ends_on, PAST_DAYS)) return "gone";
  if (today > e.ends_on) return "past";
  if (today >= e.starts_on) return "live";
  return today >= addDays(e.starts_on, -LEAD_DAYS) ? "soon" : "coming";
};

/** "6 Nov" */
export const shortDay = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** "6 to 11 Nov", "30 Dec to 1 Jan", or "6 Nov" for a single day */
export const dateRange = (e: Pick<EventParking, "starts_on" | "ends_on">) => {
  if (e.starts_on === e.ends_on) return shortDay(e.starts_on);
  const sameMonth = e.starts_on.slice(0, 7) === e.ends_on.slice(0, 7);
  return sameMonth ? `${Number(e.starts_on.slice(8))} to ${shortDay(e.ends_on)}` : `${shortDay(e.starts_on)} to ${shortDay(e.ends_on)}`;
};

/**
 * Directions search by name. A remark in brackets at the end, like
 * "(only Sunday)", is for people and is left out of the search.
 */
export const eventPlaceUrl = (place: string, e: Pick<EventParking, "area" | "city">) => {
  const name = place.replace(/\s*\([^)]*\)\s*$/, "").trim() || place;
  const query = [name, e.area, e.city].filter(Boolean).join(", ");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
};

const tidy = (row: Record<string, unknown>): EventParking => {
  const raw = Array.isArray(row.groups) ? (row.groups as unknown[]) : [];
  const groups = raw
    .map((g) => {
      const o = (g ?? {}) as { from?: unknown; places?: unknown };
      return {
        from: typeof o.from === "string" ? o.from.trim() : "",
        places: Array.isArray(o.places) ? o.places.filter((p): p is string => typeof p === "string" && p.trim() !== "").map((p) => p.trim()) : [],
      };
    })
    .filter((g) => g.places.length > 0);
  return { ...(row as unknown as EventParking), groups };
};

export const EVENT_PARKING_KEY = ["event-parking"];

/** Events this person may see. Empty when logged out, and before the update 27 SQL is run. */
export const useEventParking = (enabled: boolean) => {
  const { data, isLoading, error } = useQuery({
    queryKey: EVENT_PARKING_KEY,
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("event_parking" as never)
        .select("id, title, city, area, starts_on, ends_on, source, note, groups, is_hidden, verified_partner_name, verified_by_founder, maps_link, vehicle_types, parking_sites")
        .order("starts_on", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as unknown as Record<string, unknown>[]).map(tidy);
    },
    retry: false,
  });
  return { events: data ?? [], loading: isLoading, error: error ? (error as { message?: string }).message ?? "Could not load" : null };
};

export const useInvalidateEventParking = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: EVENT_PARKING_KEY });
};

export interface EventTeaser { title: string; city: string; starts_on: string; ends_on: string }

/** For visitors: the title and dates of events on now. No places. */
export const useEventTeaser = (enabled: boolean) => {
  const { data } = useQuery({
    queryKey: ["event-parking-teaser"],
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await rpc("event_parking_teaser");
      return error || !data ? [] : (data as EventTeaser[]);
    },
  });
  return data ?? [];
};
