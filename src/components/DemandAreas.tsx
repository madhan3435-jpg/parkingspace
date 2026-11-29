import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { rpc } from "@/lib/rpc";
import { TrendingUp } from "lucide-react";

/** An area people are searching in. needs_spaces = no private space is listed there yet. */
export interface TopArea { city: string | null; area: string; needs_spaces: boolean }

/**
 * Areas where enough different people have searched in the last 30 days.
 * Empty until there is real data (and before the update 18 SQL is run).
 */
export const useTopAreas = () => {
  const { data } = useQuery({
    queryKey: ["top-search-areas"],
    enabled: typeof window !== "undefined",
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("top_search_areas", { _limit: 6 });
      return error || !data ? [] : (data as TopArea[]);
    },
  });
  return data ?? [];
};

const chip = "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold";

/** Home screen: a small card. Shows nothing when there is no real data yet. */
export const DemandAreasHome = () => {
  const areas = useTopAreas();
  if (areas.length === 0) return null;
  const wanted = areas.filter((a) => a.needs_spaces);
  return (
    <section className="container pb-10" aria-labelledby="looking-in">
      <div className="rounded-3xl border border-border bg-card p-6">
        <h2 id="looking-in" className="flex items-center gap-2 font-display text-xl font-bold">
          <TrendingUp className="h-5 w-5 text-primary" /> People are looking for parking in
        </h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {areas.map((a) => (
            <li key={`${a.city}-${a.area}`}>
              <Link to={`/search?q=${encodeURIComponent(a.area)}`} className={`${chip} border-border hover:border-primary`}>
                {a.area}
                {a.needs_spaces && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                    High demand
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
        {wanted.length > 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            High demand means people are searching there and no private space is listed yet.{" "}
            <Link to="/owner/spaces/new" className="font-semibold text-primary">Have a space there? List it</Link>
          </p>
        )}
      </div>
    </section>
  );
};

/** Business page section. Hidden until there is real data. */
export const DemandAreasLanding = ({ ink, amber, display }: { ink: string; amber: string; display: React.CSSProperties }) => {
  const areas = useTopAreas();
  if (areas.length === 0) return null;
  return (
    <section id="looking" className="scroll-mt-20 py-16 sm:py-24">
      <div className="container">
        <h2 style={display} className="max-w-2xl text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Where people are looking</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          These are the areas people searched most in the app in the last 30 days.
        </p>
        <ul className="mt-8 flex flex-wrap gap-3">
          {areas.map((a) => (
            <li key={`${a.city}-${a.area}`} className={`${chip} border-border bg-card text-base`}>
              {a.area}{a.city ? <span className="font-normal text-muted-foreground">, {a.city}</span> : null}
              {a.needs_spaces && (
                <span className="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase" style={{ background: amber, color: ink }}>
                  No space listed yet
                </span>
              )}
            </li>
          ))}
        </ul>
        <Link to="/signup" className="mt-8 inline-flex h-14 items-center rounded-full px-8 text-base font-semibold hover:opacity-90" style={{ background: amber, color: ink }}>
          Have a space in one of these areas? List it
        </Link>
      </div>
    </section>
  );
};
