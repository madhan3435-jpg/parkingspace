import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, CalendarRange, IndianRupee, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { EarningsCalculator, CalcValue } from "@/components/landing/EarningsCalculator";

interface MySpace {
  id: string; name: string; status: string; is_available: boolean | null;
  monthly_enabled: boolean | null; monthly_price: number | null; monthly_car_price?: number | null; monthly_bike_price?: number | null; images: string[] | null;
}

/** One plain line about a space the person has listed. */
const spaceState = (s: MySpace): { text: string; ok: boolean } => {
  if (s.status === "pending") return { text: "Waiting for approval", ok: false };
  if (s.status !== "approved") return { text: "Not approved. Write to support@theparkingspace.in", ok: false };
  const hasMonthlyPrice = s.monthly_enabled && [s.monthly_car_price, s.monthly_bike_price, s.monthly_price].some((price) => Number(price) > 0);
  if (!hasMonthlyPrice) return { text: "No price yet: hidden from search until you set one", ok: false };
  if (s.is_available === false) return { text: "Bookings are switched off", ok: false };
  return { text: "Taking bookings", ok: true };
};

const earnSteps = [
  { icon: MapPin, text: "Tell us where it is: the address and a pin on the map." },
  { icon: IndianRupee, text: "Set your price for 30 days. Adding a photo is optional." },
  { icon: Phone, text: "A Space Seeker sends a request. You accept, and they pay you directly at the start." },
];

/**
 * Home screen, after login: how to earn from an empty space (with the same
 * calculator as the business page), and what a monthly pass is. People who
 * have already listed see how their space stands instead of the pitch.
 */
export const EarnCard = () => {
  const { user } = useAuth();
  const [showCalc, setShowCalc] = useState(false);
  const [calc, setCalc] = useState<CalcValue | null>(null);

  const { data: mine = [] } = useQuery({
    queryKey: ["home-my-spaces", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.from("parking_spaces") as any)
        .select("id, name, status, is_available, monthly_enabled, monthly_price, monthly_car_price, monthly_bike_price, images")
        .eq("owner_id", user!.id).is("deleted_at", null)
        .order("created_at", { ascending: false });
      return error || !data ? [] : (data as MySpace[]);
    },
  });

  // The price from the calculator is carried into the listing form
  const listHref = showCalc && calc && calc.price > 0
    ? `/owner/spaces/new?price=${calc.price}&vehicle=${calc.vehicle}&spaces=${calc.spaces}`
    : "/owner/spaces/new";

  const taking = mine.filter((s) => spaceState(s).ok).length;
  const needs = mine.find((s) => !spaceState(s).ok);

  return (
    <section className="container pb-10" aria-labelledby="earn-heading">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-8">
          {mine.length > 0 ? (
            <>
              <h2 id="earn-heading" className="font-display text-2xl font-bold sm:text-3xl">
                {mine.length === 1
                  ? (taking === 1 ? "Your space is taking bookings" : "Your space is not in search yet")
                  : `You have ${mine.length} spaces listed`}
              </h2>
              <ul className="mt-4 divide-y rounded-2xl border border-border">
                {mine.slice(0, 3).map((s) => {
                  const st = spaceState(s);
                  return (
                    <li key={s.id} className="flex min-w-0 flex-col items-start gap-1 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <span className="min-w-0 truncate text-sm font-medium">{s.name}</span>
                      <span className={`max-w-full break-words text-left text-xs [overflow-wrap:anywhere] sm:shrink-0 sm:text-right ${st.ok ? "font-semibold text-emerald-700 dark:text-emerald-400" : "font-semibold text-amber-700 dark:text-amber-400"}`}>
                        {st.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {mine.length > 3 && <p className="mt-2 text-xs text-muted-foreground">and {mine.length - 3} more in My Spaces.</p>}
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild className="h-12 rounded-xl px-6 text-base">
                  <Link to="/owner/dashboard">{needs ? "Open My Spaces to fix it" : "My Spaces"}</Link>
                </Button>
                <Button asChild variant="outline" className="h-12 rounded-xl px-5">
                  <Link to={listHref}>List another space</Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 id="earn-heading" className="font-display text-2xl font-bold sm:text-3xl">Have an empty parking space? Earn every month.</h2>
              <ol className="mt-5 space-y-3">
                {earnSteps.map((step, i) => (
                  <li key={step.text} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                    <span className="pt-1 text-sm leading-relaxed text-foreground">{step.text}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs text-muted-foreground">
                Your name and mobile number are shown to Space Seekers who are logged in, so they can call you. You set the price, and listing is free.
              </p>
            </>
          )}

          {/* The calculator starts closed, to keep the home screen short on phones */}
          <div className="mt-5 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setShowCalc((v) => !v)}
              aria-expanded={showCalc}
              aria-controls="home-earn-calc"
              className="flex w-full items-center justify-between gap-3 text-left text-base font-semibold text-primary"
            >
              See what you could earn
              <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${showCalc ? "rotate-180" : ""}`} />
            </button>
            {showCalc && (
              <div id="home-earn-calc" className="mt-5">
                <EarningsCalculator compact onChange={setCalc} />
              </div>
            )}
          </div>

          {mine.length === 0 && (
            <Button asChild className="mt-5 h-14 w-full rounded-2xl text-base sm:w-auto sm:px-10">
              <Link to={listHref}>List my space</Link>
            </Button>
          )}
        </div>

        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10">
            <CalendarRange className="h-5 w-5 text-primary" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">What is a monthly pass?</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            30 days of parking for one vehicle in a private space. You pay the Space Provider directly at the start, by cash or UPI.
            You show a code only on the first day.
          </p>
          <Link to="/search" className="mt-4 inline-block text-sm font-semibold text-primary">Find a space ›</Link>
        </div>
      </div>
    </section>
  );
};

export default EarnCard;
