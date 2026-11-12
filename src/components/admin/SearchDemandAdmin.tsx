import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { saveAppSetting } from "@/hooks/useAppSettings";
import { Loader2, TrendingUp } from "lucide-react";

interface AreaRow { city: string | null; area: string; searches: number; people: number; spaces: number }
interface UnmatchedRow { query: string; city: string | null; searches: number; people: number }
interface Stats { min_people: number; total: number; areas: AreaRow[]; unmatched: UnmatchedRow[] }

/** Admin: the real search numbers behind "People are looking for parking in…". */
export const SearchDemandAdmin = () => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-search-stats"],
    queryFn: async () => {
      const { data, error } = await rpc("admin_search_stats", { _days: 30 });
      return error ? null : (data as Stats);
    },
  });
  // "Tell me when it opens" taps, by city
  const { data: interest = [] } = useQuery({
    queryKey: ["admin-city-interest"],
    queryFn: async () => {
      const { data, error } = await rpc("admin_city_interest");
      return error || !data ? [] : (data as { city: string; people: number }[]);
    },
  });
  const [minPeople, setMinPeople] = useState("3");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data) setMinPeople(String(data.min_people)); }, [data]);

  const saveMin = async () => {
    const n = Math.round(Number(minPeople));
    if (!Number.isFinite(n) || n < 1 || n > 1000) {
      toast({ title: "Enter a number from 1 to 1000", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await saveAppSetting("demand", { min_people: n });
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-search-stats"] });
    qc.invalidateQueries({ queryKey: ["top-search-areas"] });
    toast({ title: "Saved" });
  };

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="text-foreground flex items-center gap-2 text-base sm:text-lg">
          <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
          Where people are searching
        </CardTitle>
        <CardDescription className="text-muted-foreground text-sm">
          Searches typed by logged-in people in the last 30 days. People see area names only, never these numbers.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : !data ? (
          <p className="text-sm text-muted-foreground">Nothing to show yet. Run the update 18 SQL in Supabase first.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3 rounded-lg bg-muted/50 p-3">
              <div>
                <p className="text-sm font-medium">Show an area after this many different people search it</p>
                <p className="text-xs text-muted-foreground">Keeps the list honest while there are only a few users.</p>
              </div>
              <Input type="number" min={1} value={minPeople} onChange={(e) => setMinPeople(e.target.value)} className="h-10 w-24" aria-label="People needed" />
              <Button size="sm" className="h-10" onClick={saveMin} disabled={saving}>
                {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save
              </Button>
            </div>

            <p className="text-sm text-muted-foreground">{data.total} searches saved in the last 30 days.</p>

            {data.areas.length > 0 && (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="p-2.5 font-medium">Area</th>
                      <th className="p-2.5 font-medium">People</th>
                      <th className="p-2.5 font-medium">Searches</th>
                      <th className="p-2.5 font-medium">Spaces listed</th>
                      <th className="p-2.5 font-medium">Shown to people</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.areas.map((a) => (
                      <tr key={`${a.city}-${a.area}`}>
                        <td className="p-2.5 font-medium">{a.area}{a.city ? <span className="font-normal text-muted-foreground">, {a.city}</span> : null}</td>
                        <td className="p-2.5 tabular-nums">{a.people}</td>
                        <td className="p-2.5 tabular-nums">{a.searches}</td>
                        <td className="p-2.5 tabular-nums">{a.spaces}</td>
                        <td className="p-2.5">{a.people >= data.min_people ? (a.spaces === 0 ? "Yes, as high demand" : "Yes") : "Not yet"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div>
              <p className="text-sm font-medium">People waiting for monthly passes ("Tell me when it opens")</p>
              {interest.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nobody has asked yet.</p>
              ) : (
                <ul className="mt-1 flex flex-wrap gap-2">
                  {interest.map((c) => (
                    <li key={c.city} className="rounded-full bg-muted px-3 py-1 text-xs">
                      {c.city} <span className="text-muted-foreground">· {c.people} {c.people === 1 ? "person" : "people"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {data.unmatched.length > 0 && (
              <div>
                <p className="text-sm font-medium">Typed text that named no known area</p>
                <p className="mb-2 text-xs text-muted-foreground">If a real area appears here often, tell Claude to add it to the area list.</p>
                <ul className="flex flex-wrap gap-2">
                  {data.unmatched.map((u) => (
                    <li key={`${u.city}-${u.query}`} className="rounded-full bg-muted px-3 py-1 text-xs">
                      {u.query} <span className="text-muted-foreground">· {u.people} {u.people === 1 ? "person" : "people"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default SearchDemandAdmin;
