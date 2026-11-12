import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
} from "@/components/ui/sheet";
import { Filter, X, Building2, Car, Landmark, ShoppingBag, Shield, Zap, Umbrella, Hotel, Route, UtensilsCrossed } from "lucide-react";

export interface FilterState {
  parkingTypes: string[];
  amenities: string[];
  priceRange: [number, number];
  onlyAvailable: boolean;
}

interface SearchFiltersProps {
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  onClearFilters: () => void;
  /** Monthly passes only: price is for 30 days and the Paid/Free types are hidden. */
  monthly?: boolean;
}

/** Top of the price slider: per hour, or for 30 days. */
export const priceMaxFor = (monthly?: boolean) => (monthly ? 10000 : 500);

const parkingTypeOptions = [
  { value: "paid", label: "Paid", icon: Car },
  { value: "free", label: "Free", icon: Car },
  { value: "government", label: "Government", icon: Landmark },
  { value: "mall", label: "Mall", icon: ShoppingBag },
  { value: "hotel", label: "Hotel", icon: Hotel },
  { value: "highway", label: "Highway", icon: Route },
  { value: "restaurant", label: "Restaurant", icon: UtensilsCrossed },
  { value: "others", label: "Others", icon: Car },
];

const amenityOptions = [
  { value: "covered", label: "Covered Parking", icon: Umbrella },
  { value: "cctv", label: "CCTV Surveillance", icon: Shield },
  { value: "ev_charging", label: "EV Charging", icon: Zap },
];

const SearchFilters = ({ filters, onFiltersChange, onClearFilters, monthly }: SearchFiltersProps) => {
  const priceMax = priceMaxFor(monthly);
  const [open, setOpen] = useState(false);
  const [localFilters, setLocalFilters] = useState<FilterState>(filters);

  const handleParkingTypeChange = (type: string, checked: boolean) => {
    const newTypes = checked
      ? [...localFilters.parkingTypes, type]
      : localFilters.parkingTypes.filter((t) => t !== type);
    setLocalFilters({ ...localFilters, parkingTypes: newTypes });
  };

  const handleAmenityChange = (amenity: string, checked: boolean) => {
    const newAmenities = checked
      ? [...localFilters.amenities, amenity]
      : localFilters.amenities.filter((a) => a !== amenity);
    setLocalFilters({ ...localFilters, amenities: newAmenities });
  };

  const handlePriceChange = (value: number[]) => {
    setLocalFilters({ ...localFilters, priceRange: [value[0], value[1]] });
  };

  const handleApply = () => {
    onFiltersChange(localFilters);
    setOpen(false);
  };

  const handleClear = () => {
    const clearedFilters: FilterState = {
      parkingTypes: [],
      amenities: [],
      priceRange: [0, priceMax],
      onlyAvailable: false,
    };
    setLocalFilters(clearedFilters);
    onClearFilters();
    setOpen(false);
  };

  const activeFilterCount =
    filters.parkingTypes.length +
    filters.amenities.length +
    (filters.onlyAvailable ? 1 : 0) +
    (filters.priceRange[0] > 0 || filters.priceRange[1] < priceMax ? 1 : 0);

  return (
    <Sheet open={open} onOpenChange={(o) => { if (o) setLocalFilters(filters); setOpen(o); }}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="relative">
          <Filter className="h-4 w-4" />
          {activeFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Filter Parking Spaces</SheetTitle>
          <SheetDescription>
            Narrow down your search with these filters
          </SheetDescription>
        </SheetHeader>

        <div className="py-6 space-y-8">
          {/* Parking Type */}
          {!monthly && (
          <div className="space-y-4">
            <Label className="text-base font-semibold">Parking Type</Label>
            <div className="grid grid-cols-2 gap-3">
              {parkingTypeOptions.map((option) => (
                <label
                  key={option.value}
                  className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                    localFilters.parkingTypes.includes(option.value)
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <Checkbox
                    checked={localFilters.parkingTypes.includes(option.value)}
                    onCheckedChange={(checked) =>
                      handleParkingTypeChange(option.value, checked as boolean)
                    }
                  />
                  <option.icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{option.label}</span>
                </label>
              ))}
            </div>
          </div>
          )}

          {/* Amenities */}
          <div className="space-y-4">
            <Label className="text-base font-semibold">Amenities</Label>
            <div className="space-y-3">
              {amenityOptions.map((option) => (
                <label
                  key={option.value}
                  className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                    localFilters.amenities.includes(option.value)
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <Checkbox
                    checked={localFilters.amenities.includes(option.value)}
                    onCheckedChange={(checked) =>
                      handleAmenityChange(option.value, checked as boolean)
                    }
                  />
                  <option.icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">{monthly ? "Price for 30 days (₹)" : "Price Range (₹/hr)"}</Label>
              <span className="text-sm text-muted-foreground">
                ₹{localFilters.priceRange[0]} - ₹{localFilters.priceRange[1]}
              </span>
            </div>
            <Slider
              value={localFilters.priceRange}
              onValueChange={handlePriceChange}
              min={0}
              max={priceMax}
              step={monthly ? 250 : 10}
              className="py-4"
            />
          </div>

          {/* Only Available */}
          <div className="space-y-4">
            <label className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer hover:border-primary/50">
              <Checkbox
                checked={localFilters.onlyAvailable}
                onCheckedChange={(checked) =>
                  setLocalFilters({ ...localFilters, onlyAvailable: checked as boolean })
                }
              />
              <div>
                <span className="text-sm font-medium">Only show available spots</span>
                <p className="text-xs text-muted-foreground">Hide parking spaces with no available slots</p>
              </div>
            </label>
          </div>
        </div>

        <SheetFooter className="gap-3">
          <Button variant="outline" onClick={handleClear} className="flex-1">
            <X className="mr-2 h-4 w-4" />
            Clear All
          </Button>
          <Button onClick={handleApply} className="flex-1">
            Apply Filters
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

export default SearchFilters;

// Active filter badges component
export const ActiveFilters = ({ 
  filters, 
  onRemoveFilter,
  monthly,
}: { 
  filters: FilterState; 
  onRemoveFilter: (type: string, value?: string) => void;
  monthly?: boolean;
}) => {
  const priceMax = priceMaxFor(monthly);
  const hasActiveFilters =
    filters.parkingTypes.length > 0 ||
    filters.amenities.length > 0 ||
    filters.onlyAvailable ||
    filters.priceRange[0] > 0 ||
    filters.priceRange[1] < priceMax;

  if (!hasActiveFilters) return null;

  return (
    <div className="flex flex-wrap gap-2 py-2">
      {filters.parkingTypes.map((type) => (
        <Badge key={type} variant="secondary" className="gap-1 capitalize">
          {type}
          <button onClick={() => onRemoveFilter("parkingType", type)}>
            <X className="h-3 w-3" />
          </button>
        </Badge>
      ))}
      {filters.amenities.map((amenity) => (
        <Badge key={amenity} variant="secondary" className="gap-1 capitalize">
          {amenity.replace("_", " ")}
          <button onClick={() => onRemoveFilter("amenity", amenity)}>
            <X className="h-3 w-3" />
          </button>
        </Badge>
      ))}
      {filters.onlyAvailable && (
        <Badge variant="secondary" className="gap-1">
          Available Only
          <button onClick={() => onRemoveFilter("available")}>
            <X className="h-3 w-3" />
          </button>
        </Badge>
      )}
      {(filters.priceRange[0] > 0 || filters.priceRange[1] < priceMax) && (
        <Badge variant="secondary" className="gap-1">
          ₹{filters.priceRange[0]}-₹{filters.priceRange[1]}
          <button onClick={() => onRemoveFilter("price")}>
            <X className="h-3 w-3" />
          </button>
        </Badge>
      )}
    </div>
  );
};
