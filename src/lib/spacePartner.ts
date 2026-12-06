import { useQuery } from "@tanstack/react-query";
import { rpc } from "@/lib/rpc";

/** The space partner behind a listing, as a logged-in car partner sees them. */
export interface SpacePartner {
  space_id: string;
  owner_id: string;
  name: string | null;
  phone: string | null;
  verified: boolean;
  email_verified: boolean;
}

/** "+919876543210" → "98765 43210" */
export const formatPhone = (p?: string | null) => {
  if (!p) return "";
  const d = p.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p;
};

export const fetchSpacePartners = async (spaceIds: string[]): Promise<Record<string, SpacePartner>> => {
  if (spaceIds.length === 0) return {};
  const { data, error } = await rpc("get_space_partners", { _space_ids: spaceIds });
  if (error || !data) return {};
  return Object.fromEntries((data as SpacePartner[]).map((p) => [p.space_id, p]));
};

/** Name and number for these spaces. Empty when logged out. */
export const useSpacePartners = (spaceIds: (string | null | undefined)[], loggedIn: boolean) => {
  const unique = [...new Set(spaceIds.filter((x): x is string => !!x))].sort();
  const { data } = useQuery({
    queryKey: ["space-partners", unique.join(",")],
    enabled: loggedIn && unique.length > 0,
    staleTime: 60_000,
    queryFn: () => fetchSpacePartners(unique),
  });
  return data ?? {};
};
