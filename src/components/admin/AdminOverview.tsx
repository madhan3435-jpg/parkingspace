import { useEffect, useMemo, useState } from "react";
import { format, startOfDay, startOfMonth, subDays, addDays } from "date-fns";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rpc, tidyExpiredBookings } from "@/lib/rpc";
import { useAppSettings } from "@/hooks/useAppSettings";
import { AppFeedbackCard } from "./AppFeedbackCard";
import { Calendar, IndianRupee, Wallet, Landmark, Users, UserCheck, MapPin, Loader2, TrendingUp } from "lucide-react";

interface Stats {
  bookings: {
    total: number; pending: number; confirmed: number; completed: number; cancelled: number;
    revenue: number; owner_earnings: number; platform_earnings: number;
  };
  users: { new: number; total: number };
  owners: { with_listings_new: number; with_listings_total: number };
  listings: { new: number; total: number; approved: number; pending: number; rejected: number; suspended: number };
  daily: { day: string; bookings: number; revenue: number; platform: number }[];
  top_spaces: { name: string; address: string; bookings: number; revenue: number }[];
}

type Preset = "today" | "7d" | "30d" | "month" | "all" | "custom";

const PRESETS: { id: Preset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function rangeFor(preset: Preset, from: string, to: string): { from: Date | null; to: Date | null } {
  const today = startOfDay(new Date());
  switch (preset) {
    case "today": return { from: today, to: addDays(today, 1) };
    case "7d": return { from: subDays(today, 6), to: addDays(today, 1) };
    case "30d": return { from: subDays(today, 29), to: addDays(today, 1) };
    case "month": return { from: startOfMonth(today), to: addDays(today, 1) };
    case "all": return { from: null, to: null };
    case "custom":
      return {
        from: from ? startOfDay(new Date(from)) : null,
        to: to ? addDays(startOfDay(new Date(to)), 1) : null,
      };
  }
}

export const AdminOverview = () => {
  const { settings } = useAppSettings();
  const [preset, setPreset] = useState<Preset>("30d");
  const [customFrom, setCustomFrom] = useState(format(subDays(new Date(), 29), "yyyy-MM-dd"));
  const [customTo, setCustomTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const range = useMemo(() => rangeFor(preset, customFrom, customTo), [preset, customFrom, customTo]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      await tidyExpiredBookings();
      const { data, error } = await rpc("admin_stats", {
        _from: range.from?.toISOString() ?? null,
        _to: range.to?.toISOString() ?? null,
      });
      if (cancelled) return;
      if (error) setError(error.message);
      else setStats(data as Stats);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [range]);

  const rangeLabel =
    preset === "all" ? "All time"
    : range.from && range.to ? `${format(range.from, "d MMM yyyy")} – ${format(subDays(range.to, 1), "d MMM yyyy")}`
    : "Choose dates";

  const cards = stats ? [
    { label: "Bookings", value: stats.bookings.total.toLocaleString("en-IN"), sub: `${stats.bookings.completed} completed, ${stats.bookings.confirmed} in progress`, icon: Calendar },
    { label: "Revenue", value: inr(stats.bookings.revenue), sub: "Completed parking only", icon: IndianRupee },
    { label: "Platform earnings", value: inr(stats.bookings.platform_earnings), sub: `Commission now ${settings.commissionPercent}%`, icon: Landmark },
    { label: "Space Provider earnings", value: inr(stats.bookings.owner_earnings), sub: "Revenue minus platform fee", icon: Wallet },
    { label: "New users", value: stats.users.new.toLocaleString("en-IN"), sub: `${stats.users.total} in total`, icon: Users },
    { label: "Active owners", value: stats.owners.with_listings_new.toLocaleString("en-IN"), sub: `${stats.owners.with_listings_total} owners with listings`, icon: UserCheck },
    { label: "New listings", value: stats.listings.new.toLocaleString("en-IN"), sub: `${stats.listings.approved} live · ${stats.listings.pending} pending`, icon: MapPin },
    { label: "Cancelled", value: stats.bookings.cancelled.toLocaleString("en-IN"), sub: `${stats.bookings.pending} still waiting for Space Provider`, icon: TrendingUp },
  ] : [];

  return (
    <div className="space-y-4">
      {/* Date filter */}
      <Card className="bg-card border-border">
        <CardContent className="p-3 sm:p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={preset === p.id ? "default" : "outline"}
                className="h-8 text-xs"
                onClick={() => setPreset(p.id)}
              >
                {p.label}
              </Button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <div className="space-y-1">
                <Label htmlFor="from" className="text-xs">From</Label>
                <Input id="from" type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} className="h-9" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="to" className="text-xs">To</Label>
                <Input id="to" type="date" value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} className="h-9" />
              </div>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{rangeLabel} · bookings counted by the date they were made</p>
        </CardContent>
      </Card>

      {error ? (
        <Card><CardContent className="p-6 text-sm text-destructive">Couldn't load numbers: {error}</CardContent></Card>
      ) : loading && !stats ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : stats && (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {cards.map((c) => (
              <Card key={c.label} className="bg-card border-border">
                <CardContent className="p-3 sm:p-4">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <c.icon className="h-4 w-4 text-primary" />
                    <span className="text-xs">{c.label}</span>
                  </div>
                  <p className="text-lg sm:text-2xl font-bold text-foreground">{c.value}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{c.sub}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-4 mt-4">
            <Card className="bg-card border-border lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-foreground">Revenue by day</CardTitle>
                <CardDescription className="text-xs">Confirmed and completed bookings</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {stats.daily.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center pt-20">No bookings in this period</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.daily.map((d) => ({ ...d, label: format(new Date(d.day), "d MMM") }))}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} width={50} />
                      <Tooltip formatter={(v: number, name: string) => [inr(v), name === "revenue" ? "Revenue" : "Platform"]} />
                      <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.15} />
                      <Area type="monotone" dataKey="platform" stroke="hsl(var(--accent-foreground))" fill="transparent" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-foreground">Top spaces</CardTitle>
                <CardDescription className="text-xs">By revenue in this period</CardDescription>
              </CardHeader>
              <CardContent>
                {stats.top_spaces.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No bookings yet</p>
                ) : (
                  <div className="space-y-3">
                    {stats.top_spaces.map((s, i) => (
                      <div key={`${s.name}-${i}`} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{s.name}</p>
                          <p className="text-xs text-muted-foreground truncate">{s.address}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-semibold">{inr(s.revenue)}</p>
                          <p className="text-[11px] text-muted-foreground">{s.bookings} bookings</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="bg-card border-border mt-4">
            <CardContent className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                ["Live listings", stats.listings.approved],
                ["Pending review", stats.listings.pending],
                ["Rejected", stats.listings.rejected],
                ["Suspended", stats.listings.suspended],
              ].map(([label, n]) => (
                <div key={label as string}>
                  <p className="text-xl font-bold text-foreground">{n as number}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
      <AppFeedbackCard />
    </div>
  );
};

export default AdminOverview;
