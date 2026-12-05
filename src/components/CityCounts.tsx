import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";
import { toast } from "@/hooks/use-toast";
import { useParkingCounts, areaParkingCount, countLine, plural, CityCount } from "@/lib/counts";
import { BellRing, Check, ChevronDown, ChevronUp, Loader2, MapPin, Search } from "lucide-react";

/**
 * For visitors who are not logged in: how many places there are, never which ones.
 * Used on the business page and on Search.
 */
export const CityCountsPublic = ({ tone = "light" }: { tone?: "light" | "dark" }) => {
  const { counts } = useParkingCounts();
  const shown = counts.filter((c) => c.private_spaces + c.public_places > 0);
  if (shown.length === 0) return null;
  const dark = tone === "dark";
  return (
    <ul className="flex flex-wrap gap-2">
      {shown.map((c) => (
        <li key={c.city} className={`rounded-2xl border px-4 py-2.5 text-sm ${dark ? "border-white/20 bg-white/5 text-white" : "border-border bg-card"}`}>
          <span className="font-semibold">{c.city}</span>
          <span className={dark ? "text-white/70" : "text-muted-foreground"}> · {countLine(c)}</span>
        </li>
      ))}
    </ul>
  );
};

/** Business page: type an area, get a number. Names and locations stay behind sign-up. */
export const AreaCheck = () => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ area: string; total: number; private_spaces: number; public_places: number } | null>(null);

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    const area = text.trim();
    if (area.length < 3 || busy) return;
    setBusy(true);
    const res = await areaParkingCount(area);
    setBusy(false);
    setAnswer({ area, total: (res?.private_spaces ?? 0) + (res?.public_places ?? 0), private_spaces: res?.private_spaces ?? 0, public_places: res?.public_places ?? 0 });
  };

  return (
    <div className="w-full min-w-0 max-w-md">
      <form onSubmit={check} role="search" className="flex w-full min-w-0 items-center gap-2 rounded-2xl border border-white/25 bg-white/10 p-1.5 pl-3 sm:pl-4 focus-within:border-white/60">
        <MapPin className="h-5 w-5 shrink-0 text-white/60" />
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); setAnswer(null); }}
          placeholder="Type your area, e.g. Madhapur"
          aria-label="Check parking in your area"
          maxLength={60}
          className="min-w-0 flex-1 bg-transparent text-sm sm:text-base text-white outline-none placeholder:text-white/50"
        />
        <Button type="submit" size="sm" disabled={busy || text.trim().length < 3} className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-white px-3 sm:px-4 text-[#0F1A2E] hover:bg-white/90">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Search className="mr-1.5 h-4 w-4" />Check</>}
        </Button>
      </form>
      {answer && (
        <div className="mt-3 rounded-2xl bg-white p-4 text-[#0F1A2E]" aria-live="polite">
          {answer.total > 0 ? (
            <>
              <p className="text-lg font-bold">{plural(answer.total, "parking place", "parking places")} for "{answer.area}"</p>
              <p className="text-sm text-[#0F1A2E]/70">
                {[answer.private_spaces > 0 ? plural(answer.private_spaces, "private space with a monthly pass", "private spaces with a monthly pass") : null,
                  answer.public_places > 0 ? plural(answer.public_places, "public parking place", "public parking places") : null].filter(Boolean).join(" and ")}.
                Sign up free to see where they are.
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-bold">Nothing listed for "{answer.area}" yet</p>
              <p className="text-sm text-[#0F1A2E]/70">Try a nearby area or a metro station name. Have a space there? Sign up and list it.</p>
            </>
          )}
          <Button asChild size="sm" className="mt-3 h-10 rounded-full bg-[#FFB547] px-5 font-semibold text-[#0F1A2E] hover:bg-[#FFB547]/90">
            <Link to="/signup">Sign up free</Link>
          </Button>
        </div>
      )}
    </div>
  );
};

/**
 * Home screen after login: each city with real counts. Where a city has no private
 * spaces yet: "Monthly passes coming soon" with a "Tell me when it opens" button.
 */
export const CityCards = () => {
  const { counts, loading } = useParkingCounts();
  const qc = useQueryClient();
  const [busyCity, setBusyCity] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { data: mine = [] } = useQuery({
    queryKey: ["my-city-interest"],
    queryFn: async () => {
      const { data, error } = await supabase.from("city_interest" as never).select("city");
      return error || !data ? [] : (data as unknown as { city: string }[]).map((r) => r.city);
    },
  });

  const tellMe = async (city: string) => {
    setBusyCity(city);
    const { error } = await rpc("tell_me_city", { _city: city });
    setBusyCity(null);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["my-city-interest"] });
    toast({ title: "Noted", description: `We'll tell you when monthly passes open in ${city}.` });
  };

  const orderedCities = useMemo(
    () => [...counts].sort((a, b) => (b.private_spaces + b.public_places) - (a.private_spaces + a.public_places) || a.city.localeCompare(b.city)),
    [counts],
  );
  if (loading || counts.length === 0) return null;
  const visibleCities = showAll ? orderedCities : orderedCities.slice(0, 4);
  return (
    <section className="container pb-8 sm:pb-10" aria-labelledby="by-city">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 id="by-city" className="font-display text-xl font-bold sm:text-2xl">Parking by city</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Explore available parking across cities</p>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">{counts.length} cities</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {visibleCities.map((c: CityCount) => {
          const soon = c.private_spaces === 0;
          const asked = mine.includes(c.city);
          const total = c.private_spaces + c.public_places;
          return (
            <li key={c.city} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3.5 py-3 sm:px-4">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold">{c.city}</h3>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{total > 0 ? countLine(c) : "Parking listings coming soon"}</p>
                {soon && total > 0 && <span className="mt-1 inline-block text-[10px] font-medium text-amber-700 dark:text-amber-300">Monthly passes coming soon</span>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {total > 0 && <Button asChild size="sm" className="h-8 rounded-lg px-3 text-xs"><Link to={`/search?city=${encodeURIComponent(c.city)}`}>View</Link></Button>}
                {soon && (asked ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><Check className="h-3.5 w-3.5 text-emerald-600" /> Notified</span>
                ) : (
                  <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2 text-[11px]" disabled={busyCity === c.city} onClick={() => tellMe(c.city)}>
                    {busyCity === c.city ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="mr-1 h-3.5 w-3.5" />}Notify me
                  </Button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {counts.length > 4 && <Button type="button" variant="ghost" onClick={() => setShowAll((v) => !v)} className="mt-2 h-9 w-full rounded-xl text-sm text-primary hover:bg-primary/5">
        {showAll ? <>Show fewer cities <ChevronUp className="ml-1 h-4 w-4" /></> : <>View all {counts.length} cities <ChevronDown className="ml-1 h-4 w-4" /></>}
      </Button>}
    </section>
  );
};
