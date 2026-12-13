import { useQuery } from "@tanstack/react-query";
import { rpc } from "@/lib/rpc";

/** Real numbers for one city. Public places count confirmed ones only. No names, no locations. */
export interface CityCount { city: string; private_spaces: number; public_places: number }

/** Counts for the cities we work in. Anyone can see these, logged in or not. Empty before the update 20 SQL. */
export const useParkingCounts = () => {
  const { data, isPending } = useQuery({
    queryKey: ["parking-counts"],
    enabled: typeof window !== "undefined",
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("parking_counts");
      return error || !data ? [] : (data as CityCount[]);
    },
  });
  return { counts: data ?? [], loading: isPending };
};

/** "Check your area": how many places mention this text. Numbers only. */
export const areaParkingCount = async (text: string): Promise<{ private_spaces: number; public_places: number } | null> => {
  const { data, error } = await rpc("area_parking_count", { _text: text });
  if (error || !data) return null;
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { private_spaces: Number(row.private_spaces) || 0, public_places: Number(row.public_places) || 0 } : null;
};

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** Separate count labels: TPS-listed private parking spaces and public parking locations (directions only). */
export const countLine = (c: CityCount) =>
  [
    c.private_spaces > 0 ? plural(c.private_spaces, "private parking space", "private parking spaces") : null,
    c.public_places > 0 ? `${plural(c.public_places, "public parking location", "public parking locations")} · charges may apply` : null,
  ].filter(Boolean).join(" · ");
