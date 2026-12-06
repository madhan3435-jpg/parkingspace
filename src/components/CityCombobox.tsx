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

export function CityCombobox({ cities, value, onChange, placeholder = "Search state...", allowAll = false, className }: CityComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = useMemo(() => cities.find((state) => state.id === value), [cities, value]);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = normalizedQuery
    ? cities.filter((state) => state.name.toLowerCase().includes(normalizedQuery))
    : cities;

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(""); }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} className={cn("w-full justify-between font-normal", className)}>
          <span className="truncate">{selected ? selected.name : "Select a state"}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="z-[100] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={query} onValueChange={setQuery} placeholder={placeholder} className="h-11 text-sm" />
          <CommandList className="max-h-[min(55vh,360px)] overflow-y-auto">
            {allowAll && (
              <CommandGroup>
                <CommandItem value="all-states" onSelect={() => { onChange(null); setOpen(false); }}>
                  <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                  All States
                </CommandItem>
              </CommandGroup>
            )}
            {matches.length === 0 ? <CommandEmpty>No state found.</CommandEmpty> : (
              <CommandGroup heading="Select a state">
                {matches.map((state) => (
                  <CommandItem key={state.id} value={state.id} onSelect={() => { onChange(state.id); setOpen(false); }}>
                    <Check className={cn("mr-2 h-4 w-4", value === state.id ? "opacity-100" : "opacity-0")} />
                    <MapPin className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                    <span>{state.name}</span>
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
