import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";import { useQuery } from "@tanstack/react-query";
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
import { Search, MapPin, Banknote, KeyRound, BadgeIndianRupee, CalendarCheck, Wallet, Landmark } from "lucide-react";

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
  const [gpsPlace, setGpsPlace] = useState<{ city: string; state: string } | null>(null);
  // An explicitly searched city takes precedence; otherwise use the GPS reverse-geocoded place.
  const heroState = matchedCity?.state ?? gpsPlace?.state ?? null;
  const heroLandmark = heroState ? stateLandmarks[heroState] ?? null : null;
  const mapLocationLabel = matchedCity
    ? `${matchedCity.name} · ${matchedCity.state}`
    : gpsPlace
      ? `${gpsPlace.city} · ${gpsPlace.state}`
      : "Explore parking";
  const { data: landmarkImage } = useQuery({
    queryKey: ["home-state-landmark", heroLandmark],
    enabled: !!heroLandmark,
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({
        action: "query", generator: "search", gsrsearch: heroLandmark!,
        gsrnamespace: "6", gsrlimit: "5", prop: "imageinfo", iiprop: "url",
        iiurlwidth: "1200", format: "json", origin: "*",
      });
      const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
      if (!response.ok) throw new Error("Landmark image unavailable");
      const result = await response.json();
      const pages = Object.values(result?.query?.pages ?? {}) as Array<{ imageinfo?: Array<{ thumburl?: string; url?: string }> }>;
      return pages.find((page) => page.imageinfo?.[0]?.thumburl || page.imageinfo?.[0]?.url)?.imageinfo?.[0]?.thumburl
        ?? pages.find((page) => page.imageinfo?.[0]?.url)?.imageinfo?.[0]?.url
        ?? null;
    },
  });
  const name = firstName(profileName, user?.email);

  const goSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = where.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <MainLayout>
      {/* ── Split hero ── */}
      {/* ── Location-aware home hero ── */}
      <section className="relative isolate overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-texture opacity-[0.28] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
        {landmarkImage && (
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[58%] overflow-hidden md:block">
            <img src={landmarkImage} alt="" aria-hidden="true" className="h-full w-full object-cover object-center opacity-[0.12] grayscale" />
            <div className="absolute inset-0 bg-gradient-to-r from-background via-background/75 to-background/35" />
          </div>
        )}
        <div className="pointer-events-none absolute right-[-3rem] top-8 hidden h-64 w-64 items-center justify-center rounded-full bg-primary/[0.04] text-primary/15 md:flex">
          <Landmark className="h-40 w-40" strokeWidth={0.7} />
        </div>
        <div className="container relative grid items-center gap-10 py-10 sm:py-14 lg:py-20">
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
