import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface CityOption { id: string; name: string; state: string; }

interface CityComboboxProps {
  cities: CityOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  allowAll?: boolean;
  className?: string;
}

export function CityCombobox({ cities, value, onChange, placeholder = "Search city...", allowAll = false, className }: CityComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = useMemo(() => cities.find((city) => city.id === value), [cities, value]);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = normalizedQuery.length >= 2
    ? cities.filter((city) => `${city.name} ${city.state}`.toLowerCase().includes(normalizedQuery)).slice(0, 80)
    : [];

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(""); }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} className={cn("w-full justify-between font-normal", className)}>
          <span className="truncate">{selected ? `${selected.name}, ${selected.state}` : allowAll ? "All Cities" : "Select a city"}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={query} onValueChange={setQuery} placeholder={placeholder} />
          <CommandList>
            {allowAll && <CommandGroup>
              <CommandItem value="all-cities" onSelect={() => { onChange(null); setOpen(false); }}>
                <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                All Cities
              </CommandItem>
            </CommandGroup>}
            {normalizedQuery.length < 2 ? (
              <div className="px-3 py-4 text-center text-sm text-muted-foreground">Type at least 2 letters to see city suggestions.</div>
            ) : matches.length === 0 ? (
              <CommandEmpty>No city found.</CommandEmpty>
            ) : (
              <CommandGroup heading={`${matches.length} matching cities`}>
                {matches.map((city) => (
                  <CommandItem key={city.id} value={city.id} onSelect={() => { onChange(city.id); setOpen(false); }}>
                    <Check className={cn("mr-2 h-4 w-4", value === city.id ? "opacity-100" : "opacity-0")} />
                    <MapPin className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                    <span>{city.name}, {city.state}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
