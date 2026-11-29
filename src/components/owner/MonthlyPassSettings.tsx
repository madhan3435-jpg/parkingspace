import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { CalendarRange, Loader2 } from "lucide-react";
import { formatRupees } from "@/lib/booking";
import { useAppSettings } from "@/hooks/useAppSettings";

export interface MonthlySpace {
  id: string;
  name: string;
  parking_type: string | null;
  monthly_enabled?: boolean | null;
  monthly_price?: number | null;
}

const Row = ({ space, onSaved, monthlyOnly }: { space: MonthlySpace; onSaved: () => void; monthlyOnly: boolean }) => {
  const [editing, setEditing] = useState(false);
  const [switchOn, setOn] = useState(!!space.monthly_enabled);
  // Monthly passes only: there is no switch, just the price
  const on = monthlyOnly || switchOn;
  const [price, setPrice] = useState(space.monthly_price ? String(space.monthly_price) : "");
  const [saving, setSaving] = useState(false);
  const free = !monthlyOnly && space.parking_type === "free";
  const hasPrice = !!space.monthly_enabled && Number(space.monthly_price) > 0;

  const save = async () => {
    const value = parseFloat(price);
    if (on && !(value > 0)) {
      toast({ title: monthlyOnly ? "Set the price for 30 days" : "Set the monthly price", description: monthlyOnly ? undefined : "Or switch the monthly pass off.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("parking_spaces")
      .update({ monthly_enabled: on, monthly_price: on ? value : space.monthly_price ?? null } as never)
      .eq("id", space.id);
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: on ? `Monthly pass on: ${formatRupees(value)} for 30 days` : "Monthly pass switched off" });
    setEditing(false);
    onSaved();
  };

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium truncate">{space.name}</p>
          <p className="text-sm text-muted-foreground">
            {free ? "Free space: monthly pass not available" : hasPrice
              ? `Monthly pass: ${formatRupees(Number(space.monthly_price))} for 30 days`
              : monthlyOnly ? "No price yet. Space Seekers can't find this space." : "Monthly pass: off"}
          </p>
        </div>
        {!free && !editing && (
          <Button size="sm" variant="outline" className="h-9 rounded-lg shrink-0" onClick={() => setEditing(true)}>
            {hasPrice ? "Change" : monthlyOnly ? "Set price" : "Set up"}
          </Button>
        )}
      </div>
      {editing && (
        <div className="mt-3 space-y-3 rounded-xl border p-3">
          {!monthlyOnly && (
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={`m-${space.id}`}>Offer monthly pass</Label>
            <Switch id={`m-${space.id}`} checked={on} onCheckedChange={setOn} />
          </div>
          )}
          {on && (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`mp-${space.id}`}>Price for 30 days (₹)</Label>
              <Input id={`mp-${space.id}`} type="number" min="1" placeholder="2500" value={price}
                onChange={(e) => setPrice(e.target.value)} className="max-w-[120px]" />
            </div>
          )}
          <div className="flex gap-2">
            <Button size="sm" className="h-9 rounded-lg" onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save
            </Button>
            <Button size="sm" variant="ghost" className="h-9 rounded-lg" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </li>
  );
};

/** Space Provider turns the monthly pass on or off for each listing. */
export const MonthlyPassSettings = ({ spaces, onSaved }: { spaces: MonthlySpace[]; onSaved: () => void }) => {
  const monthlyOnly = !useAppSettings().settings.hourlyEnabled;
  if (spaces.length === 0) return null;
  return (
    <Card className="mb-6 sm:mb-8">
      <CardContent className="p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
          <CalendarRange className="h-5 w-5 text-amber-500" /> {monthlyOnly ? "Price for 30 days" : "Monthly passes"}
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          {monthlyOnly
            ? "Each space has one price for a 30-day pass. The Space Seeker pays you the full amount on the first day."
            : "Let someone park for 30 days at a fixed price. They pay you at the start."}
        </p>
        <ul className="divide-y">
          {spaces.map((s) => <Row key={s.id} space={s} onSaved={onSaved} monthlyOnly={monthlyOnly} />)}
        </ul>
      </CardContent>
    </Card>
  );
};
