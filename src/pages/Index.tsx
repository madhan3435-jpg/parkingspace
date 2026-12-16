import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { tidyText } from "@/lib/utils";
import { DemandAreasHome } from "@/components/DemandAreas";
import { CityCards } from "@/components/CityCounts";
import { EarnCard } from "@/components/home/EarnCard";
import { EventParkingSection } from "@/components/EventParking";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { useAuth } from "@/contexts/AuthContext";
import { firstName, timeGreeting } from "@/lib/greeting";
import { Search, MapPin, Banknote, KeyRound, BadgeIndianRupee, CalendarCheck, Wallet, CarFront, ShieldCheck, Navigation } from "lucide-react";

// Promises we can keep today (real numbers will replace these later)
const promises = [
  { icon: Banknote, label: "Pay at the location" },
  { icon: KeyRound, label: "Code on day one" },
  { icon: BadgeIndianRupee, label: "Free to list" },
];

// How it works: a real sequence, so the steps are numbered
const steps = [
  { icon: Search, title: "Find a space", desc: "Search near your home or office and ask for a monthly pass. The Space Provider accepts it." },
  { icon: KeyRound, title: "Show your code", desc: "On the first day, show the 4-digit code from My Bookings. Your 30 days start then." },
  { icon: Wallet, title: "Pay and park", desc: "Pay the Space Provider for the 30 days by cash or UPI. After that, come and go without a code." },
];

const Index = () => {
  const { user, profileName } = useAuth();
  const navigate = useNavigate();
  const [where, setWhere] = useState("");
  const { data: cityDirectory = [] } = useQuery({
    queryKey: ["home-city-directory"],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("cities").select("name,state").eq("is_active", true).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const matchedCity = useMemo(() => {
    const query = where.trim().toLocaleLowerCase();
    if (!query) return cityDirectory.find((city) => city.name.toLowerCase() === "hyderabad") ?? null;
    const cityQuery = query.split(",")[0].trim();
    return cityDirectory.find((city) => city.name.toLowerCase() === cityQuery)
      ?? cityDirectory.find((city) => city.name.toLowerCase().startsWith(cityQuery))
      ?? null;
  }, [cityDirectory, where]);
  const name = firstName(profileName, user?.email);

  const goSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = where.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <MainLayout>
      {/* ── Split hero ── */}
      <section className="relative isolate overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-texture opacity-[0.28] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
        <div className="container relative grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(390px,0.9fr)] lg:gap-14 lg:py-20 xl:gap-20">
          {/* Left — message */}
          <div className="space-y-7 max-w-3xl min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary animate-pulse-soft" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Public parking directions · Private monthly passes
            </div>

            {user && name && (
              <p className="text-lg font-semibold text-foreground -mb-3">
                {timeGreeting()}, {name} 👋
              </p>
            )}

            <h1 className="font-display text-[2.15rem] leading-[1.02] sm:text-6xl lg:text-[4.25rem] font-bold tracking-tight text-balance">
              Find parking
              <br />
              <span className="text-gradient-primary">near you.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-md">
              Public parking locations are for information and directions only. Charges may apply; pay the operator directly. Request a 30-day pass for a private space listed by a Space Provider.
            </p>

            {/* Search straight from the home page */}
            <form onSubmit={goSearch} role="search" className="flex items-center gap-2 max-w-md rounded-2xl border-2 border-border bg-card p-1.5 pl-4 focus-within:border-primary transition-colors">
              <MapPin className="h-5 w-5 text-muted-foreground shrink-0" />
              <input
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                placeholder="Enter a city or where you are going"
                list="tps-home-city-suggestions"
                aria-label="Where are you going?"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" size="sm" className="h-11 rounded-xl px-4">Search</Button>
            </form>

            <div className="flex flex-col sm:flex-row gap-3 max-w-md">
              <Button
                size="lg"
                asChild
                className="h-14 w-full sm:flex-1 rounded-2xl text-base gap-2 bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity"
              >
                <Link to="/search">
                  <Search className="h-5 w-5" />
                  Find Parking
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="h-14 w-full sm:flex-1 rounded-2xl text-base gap-2 border-2 hover:bg-secondary"
              >
                <Link to="/owner/spaces/new">
                  <CalendarCheck className="h-5 w-5" />
                  Earn from your space
                </Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Organising an event? <Link to="/event-parking/register" className="font-semibold text-primary underline underline-offset-4">Register event parking</Link> for Founder verification.
            </p>

            <ul className="grid max-w-md grid-cols-3 gap-2 pt-1">
              {promises.map((p) => (
                <li key={p.label} className="flex flex-col items-center gap-1 text-center text-xs leading-tight text-muted-foreground">
                  <p.icon className="h-4 w-4 text-primary" />
                  {p.label}
                </li>
              ))}
            </ul>
          </div>

          {/* Right — visual balance and a clear product explanation */}
          <div className="relative mx-auto hidden w-full max-w-[570px] lg:block">
            <div className="absolute -inset-8 rounded-[3rem] bg-primary/10 blur-3xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-border bg-card/90 p-5 shadow-2xl shadow-black/20 xl:p-7">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Parking, made simpler</p>
                  <p className="mt-1 text-xs text-muted-foreground">Explore options around your destination</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" /> TheParkingSpace
                </span>
              </div>

              <div className="relative mt-5 h-[300px] overflow-hidden rounded-2xl border border-border/70 bg-muted/60">
                <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(rgba(120,140,170,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(120,140,170,.12)_1px,transparent_1px)] [background-size:28px_28px]" />
                <div className="absolute -left-8 top-24 h-12 w-[120%] rotate-[-17deg] rounded-full border-y-[10px] border-background/90 bg-muted" />
                <div className="absolute -left-10 top-48 h-10 w-[120%] rotate-[19deg] rounded-full border-y-[8px] border-background/90 bg-muted" />
                <div className="absolute left-[16%] top-[-35px] h-[390px] w-10 rotate-[27deg] rounded-full border-x-[8px] border-background/90 bg-muted" />
                <div className="absolute right-[18%] top-[-40px] h-[390px] w-8 rotate-[-31deg] rounded-full border-x-[7px] border-background/90 bg-muted" />

                <div className="absolute left-[17%] top-[22%] flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-lg">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/15 text-primary"><CarFront className="h-4 w-4" /></span>
                  <span><span className="block text-xs font-semibold text-foreground">Public parking</span><span className="block text-[10px] text-muted-foreground">Directions & details</span></span>
                </div>
                <div className="absolute right-[9%] top-[56%] flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-lg">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/15 text-primary"><CalendarCheck className="h-4 w-4" /></span>
                  <span><span className="block text-xs font-semibold text-foreground">Private spaces</span><span className="block text-[10px] text-muted-foreground">30-day pass requests</span></span>
                </div>
                <div className="absolute left-[48%] top-[42%] grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl border-4 border-card bg-primary text-primary-foreground shadow-xl shadow-primary/30">
                  <MapPin className="h-7 w-7" />
                </div>
                <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/95 px-2.5 py-1.5 text-[10px] font-medium text-muted-foreground shadow">
                  <Navigation className="h-3 w-3 text-primary" /> Find options near your destination
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-background/70 p-3">
                  <div className="flex items-center gap-2 text-primary"><MapPin className="h-4 w-4" /><span className="text-xs font-semibold text-foreground">Explore locations</span></div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Find public parking information and directions.</p>
                </div>
                <div className="rounded-xl border border-border bg-background/70 p-3">
                  <div className="flex items-center gap-2 text-primary"><ShieldCheck className="h-4 w-4" /><span className="text-xs font-semibold text-foreground">Book private space</span></div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Request a monthly pass directly from a provider.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Event parking on now (from police advisories). Nothing when there is none. ── */}
      <EventParkingSection mode="live" layout="home" />

      {/* ── Real counts for each city, and "coming soon" where passes are not open yet ── */}
      <CityCards />

      {/* ── Earn from an empty space (with the calculator), and what a monthly pass is ── */}
      {user && <EarnCard />}

      {/* ── Where people are looking (hidden until there is real data) ── */}
      <DemandAreasHome />

      {/* ── Event parking that is over: shown as "was available" for 30 days ── */}
      <EventParkingSection mode="past" layout="home" />

      {/* ── How it works ── */}
      <section className="container pb-32 md:pb-20" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="font-display text-2xl sm:text-3xl font-bold mb-5">How it works</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map((step, i) => (
            <li key={step.title} className="relative rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <h3 className="text-lg font-semibold">{step.title}</h3>
              </div>
              <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>
    </MainLayout>
  );
};

export default Index;
