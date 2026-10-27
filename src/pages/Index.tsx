import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { Search, MapPin, Clock, ShieldCheck, ArrowRight, Star, Navigation } from "lucide-react";

const stats = [
  { value: "2,400+", label: "Verified spots" },
  { value: "18", label: "Cities live" },
  { value: "30s", label: "Avg. booking" },
];

const features = [
  { icon: Navigation, title: "Nearby in real time", desc: "GPS-aware search surfaces the closest open spots first — no scrolling required." },
  { icon: Clock, title: "Reserve in 30 seconds", desc: "Pick a slot, confirm, and pull in. Your space is held the moment you book." },
  { icon: ShieldCheck, title: "Verified & covered", desc: "Every location is ID-verified with CCTV. What you see is what you park in." },
];

const Index = () => {
  return (
    <MainLayout>
      {/* ── Split hero ── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-texture opacity-[0.4] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />
        <div className="container relative grid lg:grid-cols-2 gap-12 lg:gap-8 items-center py-14 sm:py-20 lg:py-24">
          {/* Left — message */}
          <div className="space-y-7 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary animate-pulse-soft" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Smart parking · Zero platform fees
            </div>

            <h1 className="font-display text-[2.75rem] leading-[0.98] sm:text-6xl lg:text-[4.25rem] font-bold tracking-tight text-balance">
              Park anywhere,
              <br />
              <span className="text-gradient-primary">in seconds.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-md">
              Book affordable, verified parking near you — held instantly, priced fairly, and never a hidden fee.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 max-w-md">
              <Button
                size="lg"
                asChild
                className="h-14 flex-1 rounded-2xl text-base gap-2 bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity"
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
                className="h-14 flex-1 rounded-2xl text-base gap-2 border-2 hover:bg-secondary"
              >
                <Link to="/owner/spaces/new">
                  <MapPin className="h-5 w-5" />
                  List Your Space
                </Link>
              </Button>
            </div>

            <div className="flex items-center gap-6 pt-2">
              {stats.map((s) => (
                <div key={s.label}>
                  <p className="font-display text-2xl font-bold text-foreground">{s.value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right — live map visual */}
          <div className="relative">
            <div className="relative aspect-[4/5] sm:aspect-square lg:aspect-[5/6] w-full rounded-[2rem] border border-border bg-gradient-surface shadow-xl overflow-hidden">
              <div className="absolute inset-0 grid-texture opacity-60" />
              {/* roads */}
              <div className="absolute left-0 right-0 top-1/3 h-3 bg-muted/70" />
              <div className="absolute top-0 bottom-0 left-1/2 w-3 bg-muted/70" />

              {/* primary ember pin */}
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
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Star className="h-3 w-3 fill-warning text-warning" /> 4.9
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <span className="h-2 w-2 rounded-full bg-success" /> 6 open
                  </span>
                </div>
              </div>

              {/* mini availability chip */}
              <div className="absolute right-4 top-4 rounded-full border border-border bg-card/95 backdrop-blur px-3 py-1.5 shadow-md text-xs font-medium flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success animate-pulse" /> 142 spots nearby
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature blocks ── */}
      <section className="container pb-24 md:pb-20">
        <div className="grid gap-4 md:grid-cols-3">
          {features.map((f, i) => (
            <Link
              key={f.title}
              to="/search"
              className="group relative rounded-3xl border border-border bg-card p-6 transition-all hover:-translate-y-1 hover:shadow-lg hover:border-primary/40"
            >
              <span className="absolute right-5 top-5 font-display text-sm font-bold text-muted-foreground/30">0{i + 1}</span>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground transition-colors group-hover:bg-gradient-primary group-hover:text-primary-foreground">
                <f.icon className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0">
                Explore <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </MainLayout>
  );
};

export default Index;
