import { useEffect, useState } from "react";
import { addDays, startOfDay, startOfMonth } from "date-fns";
import { Card, CardContent } from "@/components/ui/card";
import { rpc } from "@/lib/rpc";
import { useAuth } from "@/contexts/AuthContext";
import { Crown, Loader2 } from "lucide-react";
import { FounderEngagement } from "@/components/admin/FounderEngagement";

interface Slice {
  bookings: { total: number; pending: number; completed: number; confirmed: number; revenue: number; platform_earnings: number; owner_earnings: number };
  users: { total: number; new: number };
  owners: { with_listings_total: number };
  listings: { approved: number; pending: number };
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

/** Founder-only headline numbers: turnover today / this month / all time. */
export const FounderSummary = () => {
  const { user } = useAuth();
  const [today, setToday] = useState<Slice | null>(null);
  const [month, setMonth] = useState<Slice | null>(null);
  const [all, setAll] = useState<Slice | null>(null);

  useEffect(() => {
    const d = startOfDay(new Date());
    const tomorrow = addDays(d, 1).toISOString();
    const get = (from: Date | null) =>
      rpc("admin_stats", { _from: from?.toISOString() ?? null, _to: from ? tomorrow : null }).then(
        ({ data }: { data: Slice | null }) => data,
      );
    Promise.all([get(d), get(startOfMonth(d)), get(null)]).then(([t, m, a]) => {
      setToday(t);
      setMonth(m);
      setAll(a);
    });
  }, []);

  const name = (user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] || "Founder";

  return (
    <>
    <Card className="border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <Crown className="h-5 w-5 text-amber-500" />
          <div>
            <p className="font-semibold text-foreground">Welcome back, {name}</p>
            <p className="text-xs text-muted-foreground">Founder view · everything at a glance</p>
          </div>
        </div>

        {!all ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Turnover today", value: today?.bookings.revenue ?? 0, sub: `${today?.bookings.completed ?? 0} completed` },
                { label: "Turnover this month", value: month?.bookings.revenue ?? 0, sub: `${month?.bookings.completed ?? 0} completed` },
                { label: "Turnover all time", value: all.bookings.revenue, sub: `${all.bookings.completed} completed` },
              ].map((c) => (
                <div key={c.label} className="rounded-xl bg-background/70 border border-border/60 p-3">
                  <p className="text-[11px] sm:text-xs text-muted-foreground">{c.label}</p>
                  <p className="text-lg sm:text-2xl font-bold text-foreground">{inr(c.value)}</p>
                  <p className="text-[11px] text-muted-foreground">{c.sub}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-3 text-center">
              {[
                ["Platform earnings", inr(all.bookings.platform_earnings)],
                ["Space Provider earnings", inr(all.bookings.owner_earnings)],
                ["Users", `${all.users.total} (+${month?.users.new ?? 0} this month)`],
                ["Space Providers", String(all.owners.with_listings_total)],
                ["Live listings", `${all.listings.approved}${all.listings.pending ? ` · ${all.listings.pending} pending` : ""}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-background/50 p-2">
                  <p className="text-sm sm:text-base font-semibold text-foreground">{value}</p>
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>

            {(all.bookings.pending > 0 || all.bookings.confirmed > 0) && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-3">
                Not in turnover yet:
                {all.bookings.pending > 0 && ` ${all.bookings.pending} waiting for Space Provider`}
                {all.bookings.pending > 0 && all.bookings.confirmed > 0 && ","}
                {all.bookings.confirmed > 0 && ` ${all.bookings.confirmed} accepted or parked`}.
                {" "}They count once the Space Seeker checks out.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
    <FounderEngagement />
    </>
  );
};

export default FounderSummary;
