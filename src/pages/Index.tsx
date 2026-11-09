import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { useAuth } from "@/contexts/AuthContext";
import { firstName, timeGreeting } from "@/lib/greeting";
import { Search, MapPin, Banknote, KeyRound, BadgeIndianRupee, CalendarCheck, Wallet } from "lucide-react";

// Promises we can keep today (real numbers will replace these later)
const promises = [
  { icon: Banknote, label: "Pay at the location" },
  { icon: KeyRound, label: "Code check-in" },
  { icon: BadgeIndianRupee, label: "Free to list" },
];

// How it works: a real sequence, so the steps are numbered
const steps = [
  { icon: Search, title: "Find and book", desc: "Search near where you're going and send a booking request. The space partner accepts it." },
  { icon: KeyRound, title: "Show your code", desc: "When you arrive, show the 4-digit code from My Bookings. Parking time starts only then." },
  { icon: Wallet, title: "Park and pay", desc: "Show your second code when you leave and pay the space partner by cash or UPI. Only for the time you parked." },
];

const Index = () => {
  const { user, profileName } = useAuth();
  const navigate = useNavigate();
  const [where, setWhere] = useState("");
  const name = firstName(profileName, user?.email);

  const goSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = where.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <MainLayout>
      {/* ── Split hero ── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-texture opacity-[0.4] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />
        <div className="container relative grid lg:grid-cols-2 gap-12 lg:gap-8 items-center py-14 sm:py-20 lg:py-24">
          {/* Left — message */}
          <div className="space-y-7 max-w-xl min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary animate-pulse-soft" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Parking near you, paid at the spot
            </div>

            {user && name && (
              <p className="text-lg font-semibold text-foreground -mb-3">
                {timeGreeting()}, {name} 👋
              </p>
            )}

            <h1 className="font-display text-[2.15rem] leading-[1.02] sm:text-6xl lg:text-[4.25rem] font-bold tracking-tight text-balance">
              Parking near you,
              <br />
              <span className="text-gradient-primary">booked in minutes.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-md">
              Find a spot, show your code when you arrive, and pay the space partner directly. You pay only for the time you park.
            </p>

            {/* Search straight from the home page */}
            <form onSubmit={goSearch} role="search" className="flex items-center gap-2 max-w-md rounded-2xl border-2 border-border bg-card p-1.5 pl-4 focus-within:border-primary transition-colors">
              <MapPin className="h-5 w-5 text-muted-foreground shrink-0" />
              <input
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                placeholder="Where are you going?"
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

            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
              {promises.map((p) => (
                <li key={p.label} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <p.icon className="h-4 w-4 text-primary" />
                  {p.label}
                </li>
              ))}
            </ul>
          </div>

          {/* Right — live map visual */}
          <div className="relative">
            <div className="relative aspect-[4/5] sm:aspect-square lg:aspect-[5/6] w-full rounded-[2rem] border border-border bg-gradient-surface shadow-xl overflow-hidden">
              <div className="absolute inset-0 grid-texture opacity-60" />
              {/* roads */}
              <div className="absolute left-0 right-0 top-1/3 h-3 bg-muted/70" />
              <div className="absolute top-0 bottom-0 left-1/2 w-3 bg-muted/70" />

              {/* primary pin */}
              <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2">
                <div className="relative flex h-14 w-14 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-primary/20 animate-pulse-soft" />
                  <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-primary shadow-primary">
                    <MapPin className="h-5 w-5 text-primary-foreground" />
                  </span>
                </div>
              </div>

              {/* secondary pins */}
              <span className="absolute left-[22%] top-[64%] h-3 w-3 rounded-full bg-foreground/30 ring-4 ring-background" />
              <span className="absolute left-[74%] top-[24%] h-3 w-3 rounded-full bg-foreground/30 ring-4 ring-background" />
              <span className="absolute left-[68%] top-[72%] h-3 w-3 rounded-full bg-foreground/30 ring-4 ring-background" />

              {/* floating spot card */}
              <div className="absolute left-4 bottom-4 right-4 sm:left-5 sm:right-auto sm:w-56 rounded-2xl border border-border bg-card/95 backdrop-blur p-3.5 shadow-lg animate-float">
                <div className="flex items-center justify-between">
                  <p className="font-display font-semibold text-sm">Banjara Hills Lot</p>
                  <span className="text-xs font-bold text-primary">₹40<span className="text-[10px] text-muted-foreground font-normal">/hr</span></span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> 350m · 2 min walk
                </p>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Example spot</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <span className="h-2 w-2 rounded-full bg-success" /> Open now
                  </span>
                </div>
              </div>

              {/* mini availability chip */}
              <div className="absolute right-4 top-4 rounded-full border border-border bg-card/95 backdrop-blur px-3 py-1.5 shadow-md text-xs font-medium flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success animate-pulse" /> Spots near you
              </div>
            </div>
          </div>
        </div>
      </section>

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
