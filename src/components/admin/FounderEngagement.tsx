import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, Clock3, LogIn, Users } from "lucide-react";
import { rpc } from "@/lib/rpc";

interface EngagementUser {
  user_id: string;
  full_name: string;
  email: string | null;
  city: string | null;
  state: string | null;
  registered_at: string;
  last_sign_in_at: string | null;
  last_active_at: string | null;
  login_count: number;
  active_today: boolean;
  active_7d: boolean;
  active_30d: boolean;
}
interface Engagement {
  registered: number;
  signed_in: number;
  never_signed_in: number;
  active_today: number;
  active_7d: number;
  active_30d: number;
  login_events_total: number;
  users: EngagementUser[];
}
const empty: Engagement = { registered: 0, signed_in: 0, never_signed_in: 0, active_today: 0, active_7d: 0, active_30d: 0, login_events_total: 0, users: [] };
const dateLabel = (value: string | null) => value
  ? new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "Never";

export const FounderEngagement = () => {
  const [data, setData] = useState<Engagement>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    rpc("founder_get_user_engagement").then(({ data: result, error: rpcError }: { data: Engagement | null; error: unknown }) => {
      if (!alive) return;
      if (rpcError || !result) setError(true);
      else setData(result);
      setLoading(false);
    }).catch(() => { if (alive) { setError(true); setLoading(false); } });
    return () => { alive = false; };
  }, []);

  const metrics = [
    { label: "Active today", value: data.active_today, icon: Activity },
    { label: "Active last 7 days", value: data.active_7d, icon: Users },
    { label: "Active last 30 days", value: data.active_30d, icon: Clock3 },
    { label: "Never signed in", value: data.never_signed_in, icon: LogIn },
  ];

  return (
    <Card className="mt-4">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4" /> User engagement & sign-ins</CardTitle>
        <p className="text-xs text-muted-foreground">Sign-in events and actual signed-in page activity. Activity is measured from TPS page visits.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? <p className="text-sm text-muted-foreground">Loading engagement data…</p> : error ? (
          <p className="text-sm text-destructive">Engagement data could not be loaded. Please refresh the dashboard.</p>
        ) : <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {metrics.map(({ label, value, icon: Icon }) => <div key={label} className="rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{label}</span><Icon className="h-4 w-4 text-muted-foreground" /></div>
              <p className="mt-1 text-xl font-bold tabular-nums">{value.toLocaleString("en-IN")}</p>
            </div>)}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span>Registered: <strong className="text-foreground">{data.registered}</strong></span>
            <span>Ever signed in: <strong className="text-foreground">{data.signed_in}</strong></span>
            <span>Recorded sign-ins since tracking began: <strong className="text-foreground">{data.login_events_total}</strong></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">User</th><th className="py-2 pr-3 font-medium">Last sign-in</th><th className="py-2 pr-3 font-medium">Last activity</th><th className="py-2 pr-3 font-medium">Sign-ins tracked</th><th className="py-2 font-medium">Usage</th>
              </tr></thead>
              <tbody>
                {data.users.slice(0, 30).map(person => <tr key={person.user_id} className="border-b last:border-0">
                  <td className="py-2.5 pr-3"><div className="font-medium">{person.full_name}</div><div className="text-xs text-muted-foreground">{person.email || "No email"}{person.city ? ` · ${person.city}` : ""}</div></td>
                  <td className="py-2.5 pr-3 text-xs">{dateLabel(person.last_sign_in_at)}</td>
                  <td className="py-2.5 pr-3 text-xs">{dateLabel(person.last_active_at)}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{person.login_count}</td>
                  <td className="py-2.5">{person.active_today ? <Badge variant="default">Today</Badge> : person.active_7d ? <Badge variant="secondary">7 days</Badge> : person.active_30d ? <Badge variant="outline">30 days</Badge> : <Badge variant="outline">Inactive</Badge>}</td>
                </tr>)}
              </tbody>
            </table>
            {data.users.length === 0 && <p className="py-5 text-center text-sm text-muted-foreground">No user records found.</p>}
            {data.users.length > 30 && <p className="pt-2 text-xs text-muted-foreground">Showing 30 most recently active or registered users.</p>}
          </div>
        </>}
      </CardContent>
    </Card>
  );
};
