import { useState } from "react";
import { addDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { formatRupees } from "@/lib/booking";
import { Bike, CalendarRange, Car, Loader2 } from "lucide-react";
import { VehicleDetails, emptyVehicleDetails, checkVehicleDetails, vehicleRpcArgs, VehicleDetailsValue } from "./VehicleDetails";
import { useAppSettings } from "@/hooks/useAppSettings";
import { CAR_SIZES, carSizeLabel, carTooBig, type CarSize } from "@/lib/spaceDetails";

interface Props {
  parkingSpaceId: string;
  monthlyPrice?: number;
  monthlyCarPrice?: number | null;
  monthlyBikePrice?: number | null;
  availableSlots: number;
  carAvailable?: number | null;
  bikeAvailable?: number | null;
  bikeCapacity?: number | null;
  /** The biggest car the Space Provider says fits (small, sedan, big) */
  maxCarSize?: string | null;
  onBookingComplete?: () => void;
}

const toInput = (d: Date) => format(d, "yyyy-MM-dd");

/** Ask for a 30-day pass at a fixed price. */
export const MonthlyBookingForm = ({ parkingSpaceId, monthlyPrice: legacyPrice, monthlyCarPrice, monthlyBikePrice, availableSlots, carAvailable, bikeAvailable, bikeCapacity, maxCarSize, onBookingComplete }: Props) => {
  const today = new Date();
  const [start, setStart] = useState(toInput(today));
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const carPrice = Number(monthlyCarPrice ?? (Number(bikeCapacity ?? 0) === 0 ? legacyPrice : 0)) || 0;
  const bikePrice = Number(monthlyBikePrice ?? (Number(bikeCapacity ?? 0) > 0 ? legacyPrice : 0)) || 0;
  const [vehicleType, setVehicleType] = useState<"car" | "bike">(() => carPrice > 0 ? "car" : "bike");
  const [vehicle, setVehicle] = useState<VehicleDetailsValue>(emptyVehicleDetails);
  const [carSize, setCarSize] = useState<CarSize | "">("");
  const tooBig = vehicleType === "car" && carTooBig(carSize, maxCarSize);
  const showCarOption = carPrice > 0 && (Number(bikeCapacity ?? 0) > 0 || carPrice > 0);
  const showBikeOption = bikePrice > 0 && Number(bikeCapacity ?? 0) > 0;
  const vehicleTypes: ("car" | "bike")[] = [ ...(showCarOption ? ["car" as const] : []), ...(showBikeOption ? ["bike" as const] : []) ];
  const monthlyPrice = vehicleType === "bike" ? bikePrice : carPrice;
  const freeOfType = vehicleType === "bike"
    ? (bikeAvailable ?? availableSlots)
    : (carAvailable ?? availableSlots);
  const { settings } = useAppSettings();

  const startDate = new Date(`${start}T00:00:00`);
  const endDate = addDays(startDate, 29);
  // Optional: offer a lower price. The Space Provider accepts or declines it.
  const [offering, setOffering] = useState(false);
  const [offer, setOffer] = useState("");
  const offerValue = Math.round(Number(offer));
  const hasOffer = offering && offer.trim() !== "";
  const offerOk = offerValue >= 1 && offerValue < monthlyPrice;
  const price = hasOffer && offerOk ? offerValue : monthlyPrice;
  const fee = Math.round(price * settings.commissionPercent) / 100;
  const total = price + fee;

  const submit = async () => {
    const problem = checkVehicleDetails(vehicle);
    if (problem) {
      toast({ title: "Check the vehicle details", description: problem, variant: "destructive" });
      return;
    }
    if (vehicleType === "car" && !carSize) {
      toast({ title: "Which size is your car?", description: "Choose Small car, Sedan or Big car.", variant: "destructive" });
      return;
    }
    if (hasOffer && !offerOk) {
      toast({ title: "Check your offer", description: `Enter a price below ${formatRupees(monthlyPrice)}, or remove the offer.`, variant: "destructive" });
      return;
    }
    setBusy(true);
    const { data: bookingId, error } = await rpc("book_monthly_pass", {
      _parking_space_id: parkingSpaceId,
      _start_date: start,
      _vehicle_type: vehicleType,
      ...vehicleRpcArgs(vehicle),
      _offer_price: hasOffer ? offerValue : null,
    });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't send the request", description: error.message, variant: "destructive" });
      return;
    }
    // The car size goes on the request so the Space Provider sees it. If this
    // one step fails the request itself is still sent, so say so plainly.
    let sizeSaved = true;
    if (vehicleType === "car" && carSize && typeof bookingId === "string") {
      const res = await rpc("set_booking_car_size", { _booking_id: bookingId, _car_size: carSize });
      sizeSaved = !res.error;
    }
    if (!sizeSaved) {
      toast({ title: "Request sent, car size not saved", description: "The Space Provider will see your request without the car size." });
    }
    toast({
      title: hasOffer ? "Your offer was sent" : "Monthly pass request sent",
      description: hasOffer
        ? "If the Space Provider accepts it, your arrival code appears in My Bookings."
        : "The Space Provider will accept it, then your arrival code appears in My Bookings.",
    });
    onBookingComplete?.();
  };

  return (
    <Card>
      <CardContent className="p-5 space-y-5">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-amber-500" />
          <p className="font-semibold">{vehicleType === "bike" ? "Bike monthly pass" : "Car monthly pass"}</p>
        </div>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Vehicle type">
          {vehicleTypes.map((t) => {
            const free = t === "bike" ? (bikeAvailable ?? availableSlots) : (carAvailable ?? availableSlots);
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={vehicleType === t}
                onClick={() => setVehicleType(t)}
                className={`flex h-14 flex-col items-center justify-center rounded-xl border-2 text-sm font-semibold ${
                  vehicleType === t ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                }`}
              >
                <span className="flex items-center gap-1.5">{t === "car" ? <Car className="h-4 w-4" /> : <Bike className="h-4 w-4" />}{t === "car" ? "Car" : "Bike"}</span>
                <span className={`text-[11px] font-medium ${free > 0 ? "text-emerald-600" : "text-destructive"}`}>{free > 0 ? `${free} free` : "Full"}</span>
              </button>
            );
          })}
        </div>

        {vehicleType === "car" && (
          <div className="space-y-2">
            <p className="text-sm font-medium" id="monthly-car-size">Which size is your car?</p>
            <div role="radiogroup" aria-labelledby="monthly-car-size" className="grid grid-cols-3 gap-2">
              {CAR_SIZES.map((sz) => (
                <button
                  key={sz.value}
                  type="button"
                  role="radio"
                  aria-checked={carSize === sz.value}
                  onClick={() => setCarSize(sz.value)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-1 text-center transition-colors ${
                    carSize === sz.value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  <span className="text-sm font-semibold leading-tight">{sz.label}</span>
                  <span className="text-[11px] leading-tight">{sz.hint}</span>
                </button>
              ))}
            </div>
            {tooBig && (
              <p className="rounded-xl border border-amber-500/50 bg-amber-50 px-3 py-2 text-sm dark:bg-amber-950/20">
                This space says it fits up to {carSizeLabel(maxCarSize)}. You can still ask, but the Space Provider may say no.
              </p>
            )}
          </div>
        )}

        <VehicleDetails value={vehicle} onChange={setVehicle} idPrefix="monthly" />

        <div className="space-y-2">
          <Label htmlFor="monthly-start">Start date</Label>
          <input
            id="monthly-start"
            type="date"
            value={start}
            min={toInput(today)}
            max={toInput(addDays(today, 30))}
            onChange={(e) => e.target.value && setStart(e.target.value)}
            className="flex h-11 w-full rounded-xl border border-input bg-background px-3 text-base"
          />
        </div>

        <div className="rounded-2xl bg-muted p-4 text-center">
          <p className="text-3xl font-bold">{formatRupees(total)}</p>
          <p className="text-sm text-muted-foreground">
            {vehicleType === "bike" ? "Bike" : "Car"} · 30 days{fee > 0 ? `, includes ${formatRupees(fee)} platform fee` : ""}
          </p>
          <p className="mt-1 text-sm font-medium">
            {format(startDate, "d MMM")} – {format(endDate, "d MMM")}
          </p>
          {hasOffer && offerOk && (
            <p className="mt-1 text-xs text-muted-foreground">Your offer. The listed price is {formatRupees(monthlyPrice)}.</p>
          )}
        </div>

        {!offering ? (
          <button
            type="button"
            onClick={() => setOffering(true)}
            className="mx-auto block text-sm font-medium text-primary underline underline-offset-4"
          >
            Offer a different price
          </button>
        ) : (
          <div className="space-y-2 rounded-2xl border p-4">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="monthly-offer">Your offer for 30 days (₹)</Label>
              <Input
                id="monthly-offer"
                type="number"
                inputMode="numeric"
                min={1}
                max={monthlyPrice - 1}
                placeholder={String(Math.round(monthlyPrice * 0.9))}
                value={offer}
                onChange={(e) => setOffer(e.target.value)}
                className="h-11 max-w-[130px] text-base"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {hasOffer && !offerOk
                ? `Enter a price below ${formatRupees(monthlyPrice)}.`
                : "The Space Provider can accept or decline your offer."}
            </p>
            <button
              type="button"
              onClick={() => { setOffering(false); setOffer(""); }}
              className="text-xs text-muted-foreground underline underline-offset-4"
            >
              Remove offer, pay {formatRupees(monthlyPrice)}
            </button>
          </div>
        )}

        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li>Your 30 days start when you show your arrival code on the first day.</li>
          <li>Pay the full month to the Space Provider then, by cash or UPI.</li>
          <li>After that, come and go any time. No code needed.</li>
        </ul>

        <div className="flex items-start gap-2">
          <Checkbox id="monthly-agree" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
          <Label htmlFor="monthly-agree" className="text-sm font-normal leading-snug">
            I understand I can cancel for free only before the pass starts.
          </Label>
        </div>

        <Button size="lg" className="h-12 w-full rounded-xl" disabled={!agreed || busy || freeOfType < 1} onClick={submit}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {freeOfType < 1 ? `No free ${vehicleType} slot right now` : hasOffer && offerOk ? `Send offer of ${formatRupees(total)}` : "Request monthly pass"}
        </Button>
      </CardContent>
    </Card>
  );
};
