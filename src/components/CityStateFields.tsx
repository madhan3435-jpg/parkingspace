import { useEffect, useId, useState } from "react";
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

const INDIAN_STATES_AND_UTS = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

/** Suggests known cities and fills their state; both fields remain editable for unlisted places. */
export function CityStateFields({ city, state, onChange, idPrefix, className }: Props) {
  const listId = useId();
  const stateListId = useId();
  const [options, setOptions] = useState<Array<{ name: string; state: string }>>([]);

  useEffect(() => {
    let active = true;
    void supabase.from("cities").select("name,state").eq("is_active", true).order("name")
      .then(({ data, error }) => {
        if (!active || error || !data) return;
        setOptions(data);
      });
    return () => { active = false; };
  }, []);

  const normalized = city.trim().toLocaleLowerCase();
  const matches = options.filter(item => item.name.toLocaleLowerCase() === normalized);
  const handleCity = (value: string) => {
    const match = options.find(item => item.name.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
    onChange({ city: match?.name ?? value, state: match ? match.state : state });
  };

  return (
    <div className={className ?? "grid grid-cols-1 sm:grid-cols-2 gap-3"}>
      <div className="space-y-2">
        <Label htmlFor={idPrefix + "-city"}>City *</Label>
        <Input id={idPrefix + "-city"} list={listId} value={city} maxLength={100}
          onChange={e => handleCity(e.target.value)} onBlur={() => {
            const match = options.find(item => item.name.toLocaleLowerCase() === city.trim().toLocaleLowerCase());
            if (match) onChange({ city: match.name, state: match.state });
          }} placeholder="Enter or select your city" autoComplete="address-level2" required />
        <datalist id={listId}>
          {city.trim().length >= 2 && options.filter(item => item.name.toLocaleLowerCase().includes(normalized)).slice(0, 12).map(item =>
            <option key={item.name + item.state} value={item.name}>{item.state}</option>
          )}
        </datalist>
        {city.trim().length >= 2 && matches.length === 0 && (
          <p className="text-xs text-muted-foreground">City not listed? Enter it manually and select or type your state.</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor={idPrefix + "-state"}>State *</Label>
        <Input id={idPrefix + "-state"} list={stateListId} value={state} maxLength={100}
          onChange={e => onChange({ city, state: e.target.value })}
          placeholder="Select or enter your state" autoComplete="address-level1" required />
        <datalist id={stateListId}>
          {INDIAN_STATES_AND_UTS.map(item => <option key={item} value={item} />)}
        </datalist>
      </div>
    </div>
  );
}
