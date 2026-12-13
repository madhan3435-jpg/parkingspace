import { useEffect, useId, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export interface CityStateValue { city: string; state: string; }
interface Props {
  city: string;
  state: string;
  onChange: (value: CityStateValue) => void;
  idPrefix: string;
  className?: string;
}

/** Canonical city picker: typing two characters offers database cities and choosing one fills its state. */
export function CityStateFields({ city, state, onChange, idPrefix, className }: Props) {
  const listId = useId();
  const [unused] = useMemo(() => [null], []);
  // Fetch the canonical list from the same city catalogue used by parking listings.
  const citiesRef = useMemo(() => ({ current: [] as Array<{ name: string; state: string }> }), []);
  useEffect(() => {
    let active = true;
    supabase.from("cities").select("name,state").eq("is_active", true).order("name")
      .then(({ data, error }) => {
        if (!active || error || !data) return;
        citiesRef.current = data;
      });
    return () => { active = false; };
  }, [citiesRef]);
  const options = citiesRef.current;
  const normalized = city.trim().toLocaleLowerCase();
  const matches = options.filter(item => item.name.toLocaleLowerCase() === normalized);
  const handleCity = (value: string) => {
    const match = options.find(item => item.name.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
    onChange({ city: match?.name ?? value, state: match?.state ?? "" });
  };
  return (
    <div className={className ?? "grid grid-cols-1 sm:grid-cols-2 gap-3"}>
      <div className="space-y-2">
        <Label htmlFor={idPrefix + "-city"}>City *</Label>
        <Input id={idPrefix + "-city"} list={listId} value={city} maxLength={100}
          onChange={e => handleCity(e.target.value)} onBlur={() => {
            const match = options.find(item => item.name.toLocaleLowerCase() === city.trim().toLocaleLowerCase());
            if (match) onChange({ city: match.name, state: match.state });
          }} placeholder="Type at least 2 letters, e.g. Hyd" autoComplete="address-level2" required />
        <datalist id={listId}>
          {city.trim().length >= 2 && options.filter(item => item.name.toLocaleLowerCase().includes(normalized)).slice(0, 12).map(item =>
            <option key={item.name + item.state} value={item.name}>{item.state}</option>
          )}
        </datalist>
        {city.trim().length >= 2 && matches.length === 0 && <p className="text-xs text-muted-foreground">Choose a city from the suggestions to fill its state.</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor={idPrefix + "-state"}>State</Label>
        <Input id={idPrefix + "-state"} value={state} readOnly placeholder="Automatically filled from city" autoComplete="address-level1" />
      </div>
    </div>
  );
}
