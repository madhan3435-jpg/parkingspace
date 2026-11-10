import { useQuery } from "@tanstack/react-query";
import { rpc } from "@/lib/rpc";

/** Which of these people have the admin's verified badge. */
export const useVerifiedIds = (ids: (string | null | undefined)[]) => {
  const unique = [...new Set(ids.filter((x): x is string => !!x))].sort();
  const { data } = useQuery({
    queryKey: ["verified", unique.join(",")],
    enabled: unique.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("get_verified_user_ids", { _user_ids: unique });
      if (error) return [] as string[];
      return (data ?? []) as string[];
    },
  });
  return new Set(data ?? []);
};
