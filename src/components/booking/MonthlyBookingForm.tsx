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

interface Props {
  parkingSpaceId: string;
  monthlyPrice: number;
  availableSlots: number;
  carAvailable?: number | null;
  bikeAvailable?: number | null;
  onBookingComplete?: () => void;
}

const toInput = (d: Date) => format(d, "yyyy-MM-dd");

/** Ask for a 30-day pass at a fixed price. */
export const MonthlyBookingForm = ({ parkingSpaceId, monthlyPrice, availableSlots, carAvailable, bikeAvailable, onBookingComplete }: Props) => {
  const today = new Date();
  const [start, setStart] = useState(toInput(today));
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [vehicleType, setVehicleType] = useState<"car" | "bike">("car");
  const [vehicle, setVehicle] = useState<VehicleDetailsValue>(emptyVehicleDetails);
  const freeOfType = vehicleType === "bike" ? (bikeAvailable ?? availableSlots) : (carAvailable ?? availableSlots);
  const { settings } = useAppSettings();

  const startDate = new Date(`${start}T00:00:00`);
  const endDate = addDays(startDate, 29);
  // Optional: offer a lower price. The space partner accepts or declines it.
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
    if (hasOffer && !offerOk) {
      toast({ title: "Check your offer", description: `Enter a price below ${formatRupees(monthlyPrice)}, or remove the offer.`, variant: "destructive" });
      return;
    }
    setBusy(true);
    const { error } = await rpc("book_monthly_pass", {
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
    toast({
      title: hasOffer ? "Your offer was sent" : "Monthly pass request sent",
      description: hasOffer
        ? "If the space partner accepts it, your arrival code appears in My Bookings."
        : "The space partner will accept it, then your arrival code appears in My Bookings.",
    });
    onBookingComplete?.();
  };

  return (
    <Card>
      <CardContent className="p-5 space-y-5">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-amber-500" />
          <p className="font-semibold">Monthly pass</p>
        </div>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Vehicle type">
          {(["car", "bike"] as const).map((t) => {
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
            30 days for one vehicle{fee > 0 ? `, includes ${formatRupees(fee)} platform fee` : ""}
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
                : "The space partner can accept or decline your offer."}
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
          <li>Pay the full month to the space partner then, by cash or UPI.</li>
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
