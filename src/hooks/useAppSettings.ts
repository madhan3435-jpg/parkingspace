import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface RequiredFields {
  profile_phone: boolean;
  listing_phone: boolean;
  listing_address: boolean;
  listing_title: boolean;
  listing_description: boolean;
  listing_photo: boolean;
  listing_hours: boolean;
}

export interface AppSettings {
  commissionPercent: number;
  autoApproveListings: boolean;
  requiredFields: RequiredFields;
  /** Hourly booking. Off = private spaces are booked with a monthly pass only. */
  hourlyEnabled: boolean;
}

// Same defaults as the database, used until settings load (or if loading fails)
export const DEFAULT_SETTINGS: AppSettings = {
  commissionPercent: 0,
  autoApproveListings: true,
  hourlyEnabled: false,
  requiredFields: {
    profile_phone: true,
    listing_phone: true,
    listing_address: true,
    listing_title: false,
    listing_description: false,
    listing_photo: false,
    listing_hours: false,
  },
};

export const REQUIRED_FIELD_LABELS: Record<keyof RequiredFields, { label: string; hint: string }> = {
  profile_phone: { label: "Phone at sign-up & profile", hint: "Users must give a mobile number" },
  listing_phone: { label: "Listing: contact phone", hint: "Owner's phone on every listing" },
  listing_address: { label: "Listing: full address", hint: "At least 15 characters" },
  listing_title: { label: "Listing: title", hint: "A name for the parking space" },
  listing_description: { label: "Listing: description", hint: "At least 20 characters" },
  listing_photo: { label: "Listing: photo", hint: "At least one photo" },
  listing_hours: { label: "Listing: opening hours", hint: "Opens at / closes at" },
};

type Row = { key: string; value: Record<string, unknown> };

function parse(rows: Row[] | null): AppSettings {
  const get = (key: string) => rows?.find((r) => r.key === key)?.value ?? {};
  const commission = Number(get("commission").percent);
  const autoApprove = get("auto_approve").listings;
  return {
    hourlyEnabled: get("booking_modes").hourly === true,
    commissionPercent: Number.isFinite(commission) ? Math.min(Math.max(commission, 0), 50) : 0,
    autoApproveListings: typeof autoApprove === "boolean" ? autoApprove : DEFAULT_SETTINGS.autoApproveListings,
    requiredFields: { ...DEFAULT_SETTINGS.requiredFields, ...(get("required_fields") as Partial<RequiredFields>) },
  };
}

export const APP_SETTINGS_KEY = ["app_settings"];

export function useAppSettings() {
  const query = useQuery({
    queryKey: APP_SETTINGS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings" as never).select("key, value");
      if (error) throw error;
      return parse(data as unknown as Row[]);
    },
    staleTime: 60_000,
  });
  return { settings: query.data ?? DEFAULT_SETTINGS, loading: query.isLoading, refetch: query.refetch };
}

export function useInvalidateAppSettings() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: APP_SETTINGS_KEY });
}

/** Saves one settings row (admins only; the database enforces this). */
export async function saveAppSetting(key: string, value: Record<string, unknown>) {
  return supabase.from("app_settings" as never).upsert({ key, value } as never);
}
