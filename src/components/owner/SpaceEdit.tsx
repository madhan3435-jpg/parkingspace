import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings } from "@/hooks/useAppSettings";
import { normalizeIndianPhone, phoneSchema, PHONE_ERROR } from "@/lib/validation";
import { formatPhone } from "@/lib/spacePartner";
import { LocationPickerMap } from "@/components/LocationPickerMap";
import { Bike, Car, Loader2, MapPin, Pencil, Trash2 } from "lucide-react";

export interface EditableSpace {
  id: string;
  name: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  total_slots: number;
  car_capacity?: number | null;
  bike_capacity?: number | null;
  space_kind?: string | null;
  monthly_enabled?: boolean | null;
  monthly_price?: number | null;
  monthly_car_price?: number | null;
  monthly_bike_price?: number | null;
}

type Vehicles = "car" | "bike" | "both";

const vehiclesOf = (s: EditableSpace): Vehicles => {
  const car = s.car_capacity ?? 0, bike = s.bike_capacity ?? 0;
  if (car > 0 && bike > 0) return "both";
  return bike > 0 ? "bike" : "car";
};

const VEHICLE_CHOICES: { value: Vehicles; label: string }[] = [
  { value: "car", label: "Cars" },
  { value: "bike", label: "Bikes" },
  { value: "both", label: "Both" },
];

/** Shown when the update 31 SQL has not been run in Supabase yet */
const notInstalled = (message: string) => /owner_update_space|owner_remove_space|schema cache/i.test(message);

/**
 * My Spaces: change the name, address, map pin, mobile number and slots of a
 * space, or remove it. Open bookings are never broken: the database refuses a
 * change that would leave an accepted booking without a slot.
 */
export const SpaceEdit = ({ space, onSaved }: { space: EditableSpace; onSaved: () => void }) => {
  const { toast } = useToast();
  const monthlyOnly = !useAppSettings().settings.hourlyEnabled;
  const [open, setOpen] = useState(false);
  const [loadingPhone, setLoadingPhone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [slots, setSlots] = useState("1");
  const [vehicles, setVehicles] = useState<Vehicles>("both");
  const [carLimit, setCarLimit] = useState("");
  const [bikeLimit, setBikeLimit] = useState("");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [carPrice, setCarPrice] = useState("");
  const [bikePrice, setBikePrice] = useState("");

  const start = async () => {
    const v = vehiclesOf(space);
    setName(space.name === "Parking Space" ? "" : space.name);
    setAddress(space.address);
    setSlots(String(space.total_slots));
    setVehicles(v);
    // A limit is shown only when it is lower than the total (otherwise any slot takes either)
    setCarLimit(v === "both" && (space.car_capacity ?? 0) < space.total_slots ? String(space.car_capacity) : "");
    setBikeLimit(v === "both" && (space.bike_capacity ?? 0) < space.total_slots ? String(space.bike_capacity) : "");
    setPin(null);
    setCarPrice(space.monthly_car_price != null ? String(space.monthly_car_price) : (space.car_capacity ?? 0) > 0 ? String(space.monthly_price ?? "") : "");
    setBikePrice(space.monthly_bike_price != null ? String(space.monthly_bike_price) : (space.bike_capacity ?? 0) > 0 ? String(space.monthly_price ?? "") : "");
    setShowMap(false);
    setPhone("");
    setOpen(true);

    // The number on the listing is not in the list of spaces: read it now
    setLoadingPhone(true);
    const { data } = await rpc("get_owner_phone", { _parking_space_id: space.id });
    setLoadingPhone(false);
    if (typeof data === "string" && data) setPhone(formatPhone(data));
  };

  const save = async () => {
    const total = parseInt(slots, 10);
    if (!(total >= 1)) {
      toast({ title: "Check the slots", description: "Enter how many slots the space has.", variant: "destructive" });
      return;
    }
    if (address.trim().length < 15) {
      toast({ title: "Check the address", description: "Enter the full address, with building, street, area and PIN code.", variant: "destructive" });
      return;
    }
    const mobile = normalizeIndianPhone(phone);
    if (mobile && !phoneSchema.safeParse(mobile).success) {
      toast({ title: "Check the mobile number", description: PHONE_ERROR, variant: "destructive" });
      return;
    }

    const limit = (text: string) => (text.trim() === "" ? total : parseInt(text, 10));
    const car = vehicles === "bike" ? 0 : vehicles === "car" ? total : limit(carLimit);
    const bike = vehicles === "car" ? 0 : vehicles === "bike" ? total : limit(bikeLimit);
    if (vehicles === "both" && (!(car >= 1) || !(bike >= 1) || car > total || bike > total)) {
      toast({ title: "Check the slots", description: `Cars and bikes can each be 1 to ${total}. Leave a box empty for no limit.`, variant: "destructive" });
      return;
    }

    const carAmount = car > 0 ? (carPrice.trim() === "" ? 0 : Number(carPrice)) : 0;
    const bikeAmount = bike > 0 ? (bikePrice.trim() === "" ? 0 : Number(bikePrice)) : 0;
    if (monthlyOnly && space.space_kind === "residential" &&
        ((carAmount !== 0 && (!Number.isFinite(carAmount) || carAmount < 0)) ||
         (bikeAmount !== 0 && (!Number.isFinite(bikeAmount) || bikeAmount < 0)))) {
      toast({ title: "Check the price", description: "Enter a valid non-negative amount, or leave it blank for price on enquiry.", variant: "destructive" });
      return;
    }

    setSaving(true);
    const { data, error } = await rpc("owner_update_space", {
      _space_id: space.id,
      _name: name.trim(),
      _address: address.trim(),
      _owner_phone: mobile || null,
      _total_slots: total,
      _car_capacity: car,
      _bike_capacity: bike,
      _latitude: pin ? pin.lat : null,
      _longitude: pin ? pin.lng : null,
    });
    setSaving(false);
    if (error) {
      toast({
        title: "Not saved",
        description: notInstalled(error.message) ? "This needs the update 31 SQL in Supabase. Please tell support." : error.message,
        variant: "destructive",
      });
      return;
    }
    if (monthlyOnly && space.space_kind === "residential") {
      const hasPrice = carAmount > 0 || bikeAmount > 0;
      const { error: priceError } = await supabase.from("parking_spaces").update({
        monthly_enabled: hasPrice,
        monthly_car_price: car > 0 && carAmount > 0 ? carAmount : null,
        monthly_bike_price: bike > 0 && bikeAmount > 0 ? bikeAmount : null,
        monthly_price: carAmount > 0 ? carAmount : bikeAmount > 0 ? bikeAmount : null,
      } as never).eq("id", space.id);
      if (priceError) {
        toast({ title: "Details saved, but price was not updated", description: priceError.message, variant: "destructive" });
        onSaved();
        return;
      }
    }
    toast({ title: typeof data === "string" && data ? data : "Saved" });
    setOpen(false);
    onSaved();
  };

  const remove = async () => {
    setRemoving(true);
    const { error } = await rpc("owner_remove_space", { _space_id: space.id });
    setRemoving(false);
    setConfirmRemove(false);
    if (error) {
      toast({
        title: "Not removed",
        description: notInstalled(error.message) ? "This needs the update 31 SQL in Supabase. Please tell support." : error.message,
        variant: "destructive",
      });
      return;
    }
    toast({ title: "Space removed", description: "It is no longer shown to Space Seekers. Your finished bookings are kept." });
    setOpen(false);
    onSaved();
  };

  const busy = saving || removing;
  const hasPin = !!space.latitude && !!space.longitude;

  return (
    <>
      <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={start}>
        <Pencil className="mr-1.5 h-4 w-4" />Edit
      </Button>

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit {space.name}</DialogTitle>
            <DialogDescription>
              Update your space details and price here. Leave price blank if you prefer to discuss it by chat.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor={`se-name-${space.id}`} className="text-sm font-semibold">Name (optional)</Label>
            <Input
              id={`se-name-${space.id}`}
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 120))}
              placeholder="For example: Covered slot near Metro"
              className="h-11"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`se-address-${space.id}`} className="text-sm font-semibold">Full address</Label>
            <Textarea
              id={`se-address-${space.id}`}
              value={address}
              onChange={(e) => setAddress(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Building, street, area and PIN code"
            />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold">Place on the map</p>
            {!showMap ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4 shrink-0" />
                  {pin ? "New place chosen" : hasPin ? "Pin is set" : "No pin yet"}
                </p>
                <Button type="button" size="sm" variant="outline" className="h-9" onClick={() => setShowMap(true)}>
                  Move the pin
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {/* The typed address stays as it is: only the pin moves */}
                <LocationPickerMap
                  initialLat={pin?.lat ?? (hasPin ? Number(space.latitude) : undefined)}
                  initialLng={pin?.lng ?? (hasPin ? Number(space.longitude) : undefined)}
                  onLocationSelect={(lat, lng) => setPin({ lat, lng })}
                />
                <p className="text-xs text-muted-foreground">
                  {pin ? "New place chosen. It is saved when you tap Save." : "Tap the exact place of your parking space."}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor={`se-phone-${space.id}`} className="text-sm font-semibold">Mobile number on this space</Label>
            <Input
              id={`se-phone-${space.id}`}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={loadingPhone ? "Loading…" : "98765 43210"}
              disabled={loadingPhone}
              className="h-11"
            />
            <p className="text-xs text-muted-foreground">Space Seekers call this number about the space.</p>
            {!loadingPhone && !phone && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-800 dark:text-amber-300">
                Please add a mobile number for this space so Space Seekers can contact you. Your existing listing will remain as it is while you update it.
              </p>
            )}
          </div>

          {monthlyOnly && space.space_kind === "residential" && (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
              <div>
                <p className="text-sm font-semibold">Monthly parking price (30 days)</p>
                <p className="text-xs text-muted-foreground">Optional. Leave blank to show “Price on enquiry” and let Space Seekers chat.</p>
              </div>
              {(space.car_capacity ?? 0) > 0 && <div className="flex items-center justify-between gap-3"><Label htmlFor={`se-price-car-${space.id}`} className="flex items-center gap-2"><Car className="h-4 w-4" />Car (₹)</Label><Input id={`se-price-car-${space.id}`} type="number" min="0" step="1" inputMode="numeric" placeholder="Price on enquiry" value={carPrice} onChange={(e) => setCarPrice(e.target.value)} className="h-10 max-w-[150px]" /></div>}
              {(space.bike_capacity ?? 0) > 0 && <div className="flex items-center justify-between gap-3"><Label htmlFor={`se-price-bike-${space.id}`} className="flex items-center gap-2"><Bike className="h-4 w-4" />Bike (₹)</Label><Input id={`se-price-bike-${space.id}`} type="number" min="0" step="1" inputMode="numeric" placeholder="Price on enquiry" value={bikePrice} onChange={(e) => setBikePrice(e.target.value)} className="h-10 max-w-[150px]" /></div>}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm font-semibold" id={`se-veh-${space.id}`}>This space takes</p>
            <div role="radiogroup" aria-labelledby={`se-veh-${space.id}`} className="grid grid-cols-3 gap-2">
              {VEHICLE_CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={vehicles === c.value}
                  onClick={() => setVehicles(c.value)}
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-semibold transition-colors ${
                    vehicles === c.value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  {c.value !== "bike" && <Car className="h-4 w-4" />}
                  {c.value !== "car" && <Bike className="h-4 w-4" />}
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <Label htmlFor={`se-slots-${space.id}`} className="text-sm font-semibold">Total slots</Label>
            <Input
              id={`se-slots-${space.id}`}
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={slots}
              onChange={(e) => setSlots(e.target.value)}
              className="h-11 max-w-[120px]"
            />
          </div>

          {vehicles === "both" && (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                Optional. Leave empty if any slot can take a car or a bike. Fill in to limit how many of each.
              </p>
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor={`se-car-${space.id}`} className="flex items-center gap-2 text-sm"><Car className="h-4 w-4" />Cars, at most</Label>
                <Input id={`se-car-${space.id}`} type="number" inputMode="numeric" min={1} placeholder="Any" value={carLimit} onChange={(e) => setCarLimit(e.target.value)} className="h-10 max-w-[120px]" />
              </div>
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor={`se-bike-${space.id}`} className="flex items-center gap-2 text-sm"><Bike className="h-4 w-4" />Bikes, at most</Label>
                <Input id={`se-bike-${space.id}`} type="number" inputMode="numeric" min={1} placeholder="Any" value={bikeLimit} onChange={(e) => setBikeLimit(e.target.value)} className="h-10 max-w-[120px]" />
              </div>
            </div>
          )}

          <Button className="h-11 w-full" onClick={save} disabled={busy || loadingPhone}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
          </Button>

          <div className="border-t pt-4">
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              disabled={busy}
              className="mx-auto flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />Remove this space
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRemove} onOpenChange={(o) => !removing && setConfirmRemove(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {space.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It will no longer be shown to Space Seekers, and it leaves My Spaces. Your finished bookings and ratings are kept.
              To stop new bookings for a while instead, use the “Taking bookings” switch.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Keep the space</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); remove(); }}
              disabled={removing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Remove space
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default SpaceEdit;
