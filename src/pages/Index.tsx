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
import { Search, MapPin, Banknote, KeyRound, BadgeIndianRupee, CalendarCheck, Wallet, ShieldCheck } from "lucide-react";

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
      {/* ── Compact mobile-first parking hero ── */}
      <section className="relative isolate overflow-hidden bg-gradient-to-b from-primary/[0.035] via-background to-background">
        <div className="pointer-events-none absolute inset-0 grid-texture opacity-[0.18] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
        <div className="container relative py-7 sm:py-12 lg:py-16">
          <div className="grid grid-cols-[minmax(0,1.12fr)_minmax(112px,0.88fr)] items-center gap-2 sm:grid-cols-2 sm:gap-8 lg:gap-12">
            <div className="min-w-0 space-y-3 sm:space-y-5">
              {user && name && (
                <p className="text-sm font-semibold text-foreground sm:text-base">
                  {timeGreeting()}, {name} 👋
                </p>
              )}
              <h1 className="font-display text-[1.75rem] leading-[1.08] sm:text-5xl lg:text-6xl font-bold tracking-tight text-balance">
                Find, List &amp; Book <span className="text-gradient-primary">Parking Spaces</span>
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-muted-foreground sm:text-lg">
                Public parking directions, private monthly spaces and direct contact with providers — all in one place.
              </p>
            </div>

            <div className="relative mx-auto flex w-full max-w-[390px] flex-col items-center justify-end self-stretch">
              <div className="relative z-10 mb-[-0.25rem] grid h-14 w-14 place-items-center rounded-[1.2rem] bg-primary text-3xl font-black text-primary-foreground shadow-lg shadow-primary/25 sm:h-20 sm:w-20 sm:rounded-[1.6rem] sm:text-5xl">
                P
              </div>
              <img
                src="/images/black-contessa.svg"
                alt="Classic black Contessa car representing TheParkingSpace"
                className="relative z-10 -mt-1 w-full max-w-[360px] drop-shadow-[0_14px_12px_rgba(15,23,42,0.16)]"
                width="600"
                height="320"
                fetchPriority="high"
              />
              <p className="mt-0.5 text-center text-[10px] font-medium text-muted-foreground sm:text-sm">Parking made simple</p>
            </div>
          </div>

          <form onSubmit={goSearch} role="search" className="mt-6 flex min-h-14 items-center gap-2 rounded-2xl border-2 border-border bg-card p-1.5 pl-3 shadow-sm transition-colors focus-within:border-primary sm:mt-8 sm:min-h-16 sm:pl-5">
            <Search className="h-5 w-5 shrink-0 text-primary sm:h-6 sm:w-6" />
            <input
              value={where}
              onChange={(e) => setWhere(e.target.value)}
              placeholder="Search parking, location or city"
              list="tps-home-city-suggestions"
              aria-label="Search parking, location or city"
              maxLength={80}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground sm:text-base"
            />
            <Button type="submit" size="icon" aria-label="Search parking" className="h-11 w-11 shrink-0 rounded-xl sm:h-12 sm:w-12">
              <Search className="h-5 w-5" />
            </Button>
          </form>

          <ul className="mt-5 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-4">
            {promises.map((p) => (
              <li key={p.label} className="flex min-w-0 flex-col items-center gap-1.5 text-center text-[11px] leading-tight text-muted-foreground sm:text-sm">
                <p.icon className="h-5 w-5 text-primary sm:h-6 sm:w-6" />
                {p.label}
              </li>
            ))}
          </ul>

          <div className="mt-6 grid grid-cols-3 gap-2 sm:mt-8 sm:gap-4">
            <Link to="/parking" className="group flex min-h-[132px] min-w-0 flex-col rounded-2xl border border-border bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:min-h-[168px] sm:p-5">
              <MapPin className="mb-3 h-6 w-6 text-primary sm:h-7 sm:w-7" />
              <span className="text-sm font-bold leading-tight text-foreground sm:text-lg">Public Parking</span>
              <span className="mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">Directions &amp; details</span>
              <span className="mt-auto self-end pt-2 text-lg font-semibold text-primary" aria-hidden>→</span>
            </Link>
            <Link to="/search" className="group flex min-h-[132px] min-w-0 flex-col rounded-2xl border border-border bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:min-h-[168px] sm:p-5">
              <CalendarCheck className="mb-3 h-6 w-6 text-primary sm:h-7 sm:w-7" />
              <span className="text-sm font-bold leading-tight text-foreground sm:text-lg">Private Spaces</span>
              <span className="mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">Request a 30-day pass</span>
              <span className="mt-auto self-end pt-2 text-lg font-semibold text-primary" aria-hidden>→</span>
            </Link>
            <Link to="/owner/spaces/new" className="group flex min-h-[132px] min-w-0 flex-col rounded-2xl border border-border bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:min-h-[168px] sm:p-5">
              <Wallet className="mb-3 h-6 w-6 text-primary sm:h-7 sm:w-7" />
              <span className="text-sm font-bold leading-tight text-foreground sm:text-lg">Simple &amp; Direct</span>
              <span className="mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">Contact providers and pay directly</span>
              <span className="mt-auto self-end pt-2 text-lg font-semibold text-primary" aria-hidden>→</span>
            </Link>
          </div>

          <p className="mt-5 text-center text-xs text-muted-foreground sm:text-sm">
            Organising an event? <Link to="/event-parking/register" className="font-semibold text-primary underline underline-offset-4">Register event parking</Link> for Founder verification.
          </p>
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

      {/* ── Compact horizontal how-it-works panel ── */}
      <section className="container pb-24 md:pb-20" aria-labelledby="how-it-works">
        <div className="rounded-3xl border border-border bg-card/80 p-5 sm:p-7">
          <h2 id="how-it-works" className="font-display text-2xl font-bold">How it works</h2>
          <ol className="mt-5 grid gap-5 md:grid-cols-3 md:gap-7">
            {steps.map((step, i) => (
              <li key={step.title} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-3 text-sm"><ShieldCheck className="h-6 w-6 shrink-0 text-primary" /><span><strong className="block">Verified providers</strong><span className="text-muted-foreground">Listed by trusted providers</span></span></div>
          <div className="flex items-center gap-3 text-sm"><Wallet className="h-6 w-6 shrink-0 text-primary" /><span><strong className="block">No platform fees</strong><span className="text-muted-foreground">Contact and pay directly</span></span></div>
          <div className="flex items-center gap-3 text-sm"><MapPin className="h-6 w-6 shrink-0 text-primary" /><span><strong className="block">Across multiple cities</strong><span className="text-muted-foreground">Find parking where you need it</span></span></div>
        </div>
      </section>
    </MainLayout>
  );
};

export default Index;
