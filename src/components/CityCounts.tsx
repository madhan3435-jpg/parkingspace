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
              <p className="text-lg font-bold">Parking options in "{answer.area}"</p>
              <p className="text-sm text-[#0F1A2E]/70">
                {[answer.private_spaces > 0 ? plural(answer.private_spaces, "private parking space with a 30-day pass", "private parking spaces with a 30-day pass") : null,
                  answer.public_places > 0 ? `${plural(answer.public_places, "public parking location", "public parking locations")} · charges may apply` : null].filter(Boolean).join(" and ")}.
                Public parking charges are set by the operator and paid at the location. Private spaces can be requested with a 30-day pass. Sign up free to see listings.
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
 * Compact homepage city directory with an expandable full list.
 */
export const CityCards = () => {
  const { counts, loading } = useParkingCounts();
  const [visibleCount, setVisibleCount] = useState(3);

  const orderedCities = useMemo(
    () => [...counts].sort((a, b) => (b.private_spaces + b.public_places) - (a.private_spaces + a.public_places) || a.city.localeCompare(b.city)),
    [counts],
  );
  if (loading || counts.length === 0) return null;
  const visibleCities = orderedCities.slice(0, visibleCount);

  return (
    <section className="container pb-6 pt-3 sm:pb-8 sm:pt-5" aria-labelledby="by-city">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="by-city" className="font-display text-2xl font-bold tracking-tight sm:text-2xl">Parking by city</h2>
          <p className="mt-1 text-sm text-muted-foreground">Explore available parking across cities</p>
        </div>
        <span className="shrink-0 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">{counts.length} cities</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {visibleCities.map((city: CityCount) => {
          const total = city.private_spaces + city.public_places;
          return (
            <li key={city.city} className="flex min-h-[88px] min-w-0 items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-[0_4px_16px_rgba(15,23,42,0.045)] transition-colors hover:border-primary/35 sm:p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <MapPin className="h-7 w-7" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-bold sm:text-lg">{city.city}</h3>
                  <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted-foreground">
                    {total > 0 ? countLine(city) : "No listings yet"}
                  </p>
                </div>
              </div>
              {total > 0 && (
                <Button asChild size="sm" className="h-10 shrink-0 rounded-full px-4 text-sm font-semibold">
                  <Link to={`/search?city=${encodeURIComponent(city.city)}`}>View</Link>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {counts.length > 3 && (
        <div className="mt-2 flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={visibleCount >= counts.length}
            onClick={() => setVisibleCount((current) => Math.min(current + 10, counts.length))}
            className="h-9 flex-1 rounded-xl text-sm text-primary hover:bg-primary/5"
          >
            Show more cities <ChevronDown className="ml-1 h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={visibleCount <= 3}
            onClick={() => setVisibleCount((current) => Math.max(3, current - 10))}
            className="h-9 flex-1 rounded-xl text-sm text-primary hover:bg-primary/5"
          >
            Show less <ChevronUp className="ml-1 h-4 w-4" />
          </Button>
        </div>
      )}
    </section>
  );
};
