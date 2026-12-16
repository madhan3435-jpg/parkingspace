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
  id: string; name: string; parking_type: string | null;
  monthly_enabled?: boolean | null; monthly_price?: number | null;
  monthly_car_price?: number | null; monthly_bike_price?: number | null;
  car_capacity?: number | null; bike_capacity?: number | null;
}

const Row = ({ space, onSaved, monthlyOnly }: { space: MonthlySpace; onSaved: () => void; monthlyOnly: boolean }) => {
  const [editing, setEditing] = useState(false);
  const [switchOn, setOn] = useState(!!space.monthly_enabled);
  const on = monthlyOnly || switchOn;
  const takesCar = (space.car_capacity ?? 0) > 0 || (space.bike_capacity ?? 0) === 0;
  const takesBike = (space.bike_capacity ?? 0) > 0;
  const [carPrice, setCarPrice] = useState(space.monthly_car_price ? String(space.monthly_car_price) : "");
  const [bikePrice, setBikePrice] = useState(space.monthly_bike_price ? String(space.monthly_bike_price) : "");
  const [saving, setSaving] = useState(false);
  const free = !monthlyOnly && space.parking_type === "free";
  const carValue = Number(space.monthly_car_price ?? (takesCar ? space.monthly_price : 0));
  const bikeValue = Number(space.monthly_bike_price ?? (takesBike ? space.monthly_price : 0));
  const hasCarPrice = takesCar && carValue > 0;
  const hasBikePrice = takesBike && bikeValue > 0;
  const hasPrice = hasCarPrice || hasBikePrice;

  const save = async () => {
    const car = takesCar ? Number(carPrice) : 0;
    const bike = takesBike ? Number(bikePrice) : 0;
    if (on && ((takesCar && !(car > 0)) || (takesBike && !(bike > 0)))) {
      toast({ title: "Add each monthly price", description: "Enter a 30-day price for every vehicle this space accepts.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("parking_spaces").update({
      monthly_enabled: on,
      monthly_car_price: takesCar ? (car > 0 ? car : space.monthly_car_price ?? space.monthly_price ?? null) : null,
      monthly_bike_price: takesBike ? (bike > 0 ? bike : space.monthly_bike_price ?? space.monthly_price ?? null) : null,
      monthly_price: on ? (takesCar ? car : bike) : space.monthly_price ?? null,
    } as never).eq("id", space.id);
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    toast({ title: on ? "Monthly prices saved" : "Monthly pass switched off" });
    setEditing(false); onSaved();
  };

  return <li className="py-3 first:pt-0 last:pb-0">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0"><p className="font-medium truncate">{space.name}</p>
        <div className="text-sm text-muted-foreground space-y-0.5">
          {free ? "Free space: monthly pass not available" : hasPrice ? <>
            {hasCarPrice && <p>Car: {formatRupees(carValue)} / 30 days</p>}
            {hasBikePrice && <p>Bike: {formatRupees(bikeValue)} / 30 days</p>}
          </> : monthlyOnly ? "No price set yet. Space Seekers can still find the space and chat." : "Monthly pass: off"}
        </div>
      </div>
      {!free && !editing && <Button size="sm" variant="outline" className="h-9 rounded-lg shrink-0" onClick={() => setEditing(true)}>{hasPrice ? "Change prices" : monthlyOnly ? "Set prices" : "Set up"}</Button>}
    </div>
    {editing && <div className="mt-3 space-y-3 rounded-xl border p-3">
      {!monthlyOnly && <div className="flex items-center justify-between gap-3"><Label htmlFor={`m-${space.id}`}>Offer monthly pass</Label><Switch id={`m-${space.id}`} checked={on} onCheckedChange={setOn} /></div>}
      {on && <div className="space-y-3">
        {takesCar && <div className="flex items-center justify-between gap-3"><Label htmlFor={`mp-car-${space.id}`}>Car · 30 days (₹)</Label><Input id={`mp-car-${space.id}`} type="number" min="1" placeholder="2500" value={carPrice} onChange={e => setCarPrice(e.target.value)} className="max-w-[120px]" /></div>}
        {takesBike && <div className="flex items-center justify-between gap-3"><Label htmlFor={`mp-bike-${space.id}`}>Bike · 30 days (₹)</Label><Input id={`mp-bike-${space.id}`} type="number" min="1" placeholder="500" value={bikePrice} onChange={e => setBikePrice(e.target.value)} className="max-w-[120px]" /></div>}
        <p className="text-xs text-muted-foreground">Set a separate 30-day price for each vehicle type.</p>
      </div>}
      <div className="flex gap-2"><Button size="sm" className="h-9 rounded-lg" onClick={save} disabled={saving}>{saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save</Button><Button size="sm" variant="ghost" className="h-9 rounded-lg" onClick={() => setEditing(false)}>Cancel</Button></div>
    </div>}
  </li>;
};

export const MonthlyPassSettings = ({ spaces, onSaved }: { spaces: MonthlySpace[]; onSaved: () => void }) => {
  const monthlyOnly = !useAppSettings().settings.hourlyEnabled;
  if (!spaces.length) return null;
  return <Card className="mb-6 sm:mb-8"><CardContent className="p-4 sm:p-6">
    <h2 className="flex items-center gap-2 text-base font-semibold sm:text-lg"><CalendarRange className="h-5 w-5 text-amber-500" />{monthlyOnly ? "Monthly parking prices" : "Monthly passes"}</h2>
    <p className="mt-1 mb-4 text-sm text-muted-foreground">Set separate prices for cars and bikes. Each price covers 30 days and is paid at the start.</p>
    <ul className="divide-y">{spaces.map(s => <Row key={s.id} space={s} onSaved={onSaved} monthlyOnly={monthlyOnly} />)}</ul>
  </CardContent></Card>;
};
