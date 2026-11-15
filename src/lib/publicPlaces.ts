import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Public parking places: metro stations, railway and bus stations, the airport,
 * city parking, malls and tourist places. They are shown for information only.
 * Nothing is booked or paid through the app for these.
 */
export type PlaceKind = "metro" | "railway" | "bus" | "airport" | "city" | "mall" | "tourist" | "worship";
export type YesNo = "yes" | "no" | "unknown";

export interface PublicPlace {
  id: string;
  kind: PlaceKind;
  name: string;
  city: string;
  car: YesNo;
  bike: YesNo;
  where_text: string | null;
  note: string | null;
  confirmed: boolean;
  latitude: number | null;
  longitude: number | null;
  pin_exact: boolean;
  maps_query: string | null;
  is_hidden: boolean;
  distance?: number;
}

export const PLACE_KINDS: PlaceKind[] = ["metro", "railway", "bus", "airport", "city", "mall", "tourist", "worship"];

export const KIND_LABEL: Record<PlaceKind, string> = {
  metro: "Metro",
  railway: "Railway",
  bus: "Bus station",
  airport: "Airport",
  city: "City parking",
  mall: "Mall",
  tourist: "Tourist place",
  worship: "Place of worship",
};

/** The honest one-liner under every public place. */
export const kindNote = (kind: PlaceKind) =>
  ({
    metro: "Fees and rules are set by the metro. Check at the gate.",
    railway: "Fees and rules are set by the railway. Check at the gate.",
    bus: "Fees and rules are set by the bus station. Check at the gate.",
    airport: "Paid parking at the airport. Rates are set by the airport.",
    city: "Public parking in the city. Check the fee and the rules at the place.",
    mall: "Parking for mall visitors. Fees and rules are set by the mall. Not connected with TheParkingSpace.",
    tourist: "Parking for visitors. Fees and rules are set by the place.",
    worship: "Parking for visitors. Rules are set by the place. May be full or closed on festival days.",
  })[kind];

export const NOT_CONFIRMED = "Parking not confirmed yet. Please check at the place.";

export const yesNoText = (v: YesNo) => (v === "yes" ? "Yes" : v === "no" ? "No" : "Not confirmed");

/** Directions search by name, so Google Maps finds the exact place even if our pin is rough. */
export const directionsUrl = (p: Pick<PublicPlace, "name" | "city" | "maps_query">) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.maps_query?.trim() || `${p.name}, ${p.city}`)}`;

export const hasPin = (p: PublicPlace): p is PublicPlace & { latitude: number; longitude: number } =>
  typeof p.latitude === "number" && typeof p.longitude === "number";

export const PUBLIC_PLACES_KEY = ["public-places"];

/** Places for logged-in people. Admins also get hidden ones. Empty if the table isn't installed yet. */
export const usePublicPlaces = (enabled: boolean) => {
  const { data, isLoading } = useQuery({
    queryKey: PUBLIC_PLACES_KEY,
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("public_places" as never).select("*").order("name");
      if (error) return [] as PublicPlace[];
      return (data ?? []) as unknown as PublicPlace[];
    },
  });
  return { places: data ?? [], loading: enabled && isLoading };
};

export const useInvalidatePublicPlaces = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: PUBLIC_PLACES_KEY });
};
