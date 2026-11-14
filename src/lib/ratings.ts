import { useQuery } from "@tanstack/react-query";
import { rpc } from "@/lib/rpc";

export interface RatingSummary { average: number; total: number }

/**
 * Average rating of each space, for people who are logged in.
 * A space that is not in the result has no ratings yet.
 * `loaded` is false until the answer is in, so "No ratings yet" is never shown by mistake.
 */
export const useSpaceRatings = (spaceIds: string[], enabled: boolean) => {
  const ids = [...new Set(spaceIds)].sort();
  const { data, isSuccess } = useQuery({
    queryKey: ["space-ratings", ids],
    enabled: enabled && ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("get_space_ratings", { _space_ids: ids });
      if (error) throw error;
      const map: Record<string, RatingSummary> = {};
      ((data ?? []) as { parking_space_id: string; average: number; total: number }[]).forEach((r) => {
        map[r.parking_space_id] = { average: Number(r.average), total: Number(r.total) };
      });
      return map;
    },
  });
  return { ratings: data ?? {}, loaded: isSuccess };
};
