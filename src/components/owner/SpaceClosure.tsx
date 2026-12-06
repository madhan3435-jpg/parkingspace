import { useState } from "react";
import { addDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { DoorClosed, DoorOpen, Loader2 } from "lucide-react";
import { formatVehicleNumber, normalizeVehicleNumber, validVehicleNumber } from "@/components/booking/VehicleDetails";

export interface ClosableSpace {
  id: string;
  name: string;
  closed_from?: string | null;
  closed_until?: string | null;
  closed_for_vehicle?: string | null;
}

type Unit = "days" | "months" | "open";

const toInput = (d: Date) => format(d, "yyyy-MM-dd");

/** "open" | "closed" (closed now) | "planned" (closes on a later date) */
export const closureState = (s: Pick<ClosableSpace, "closed_from" | "closed_until">, now = Date.now()) => {
  if (!s.closed_from) return "open" as const;
  if (s.closed_until && new Date(s.closed_until).getTime() <= now) return "open" as const;
  return new Date(s.closed_from).getTime() > now ? ("planned" as const) : ("closed" as const);
};

/** "Closed. Opens again on 18 Nov." */
export const closureText = (s: ClosableSpace) => {
  const state = closureState(s);
  if (state === "open") return null;
  const until = s.closed_until ? `Opens again on ${format(new Date(s.closed_until), "d MMM")}.` : "Closed until you open it.";
  const kept = s.closed_for_vehicle ? ` Kept for ${formatVehicleNumber(s.closed_for_vehicle)}.` : "";
  return state === "planned"
    ? `Closes on ${format(new Date(s.closed_from!), "d MMM")}. ${until}${kept}`
    : `Closed. ${until}${kept}`;
};

/** Close / open control for one of the Space Provider's spaces. */
export const SpaceClosure = ({ space, onSaved }: { space: ClosableSpace; onSaved: () => void }) => {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<Unit>("days");
  const [amount, setAmount] = useState("7");
  const [from, setFrom] = useState(toInput(new Date()));
  const [vehicle, setVehicle] = useState("");
  const [busy, setBusy] = useState(false);
  const state = closureState(space);

  const reopen = async () => {
    setBusy(true);
    const { error } = await rpc("open_space", { _space_id: space.id });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't open the space", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Space is open", description: "People can book it again." });
    onSaved();
  };

  const close = async () => {
    const n = parseInt(amount, 10);
    if (unit !== "open" && !(n >= 1)) {
      toast({ title: unit === "days" ? "Enter the number of days" : "Enter the number of months", variant: "destructive" });
      return;
    }
    const number = normalizeVehicleNumber(vehicle);
    if (number && !validVehicleNumber(number)) {
      toast({ title: "Check the vehicle number", description: "It should look like TS 09 AB 1234.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const { data, error } = await rpc("close_space", {
      _space_id: space.id,
      _from: from,
      _amount: unit === "open" ? null : n,
      _unit: unit,
      _vehicle_number: number || null,
    });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't close the space", description: error.message, variant: "destructive" });
      return;
    }
    const result = data as { closed_until: string | null; open_bookings: number };
    toast({
      title: result.closed_until ? `Closed. Opens again on ${format(new Date(result.closed_until), "d MMM")}` : "Closed until you open it",
      description: result.open_bookings > 0
        ? `${result.open_bookings} booking${result.open_bookings > 1 ? "s" : ""} already made stay as they are.`
        : "No new bookings will come in.",
    });
    setOpen(false);
    onSaved();
  };

  return (
    <>
      {state === "open" ? (
        <Button size="sm" variant="outline" className="h-9 rounded-lg" onClick={() => setOpen(true)}>
          <DoorClosed className="mr-1.5 h-4 w-4" />Close
        </Button>
      ) : (
        <Button size="sm" className="h-9 rounded-lg" disabled={busy} onClick={reopen}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <DoorOpen className="mr-1.5 h-4 w-4" />}
          {state === "planned" ? "Cancel closing" : "Open now"}
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Close {space.name}</DialogTitle>
            <DialogDescription>
              No new bookings come in while it is closed. Bookings already made stay as they are.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="space-y-2">
              <Label>Close for</Label>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Close for">
                {([["days", "Days"], ["months", "Months"], ["open", "Until I open it"]] as const).map(([u, label]) => (
                  <button
                    key={u}
                    type="button"
                    role="radio"
                    aria-checked={unit === u}
                    onClick={() => { setUnit(u); if (u === "months") setAmount("1"); if (u === "days") setAmount("7"); }}
                    className={`h-12 rounded-xl border-2 px-2 text-sm font-semibold ${unit === u ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {unit !== "open" && (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor={`close-n-${space.id}`}>{unit === "days" ? "How many days" : "How many months"}</Label>
                <Input
                  id={`close-n-${space.id}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={unit === "days" ? 365 : 24}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-11 max-w-[110px] text-base"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`close-from-${space.id}`}>Starting</Label>
              <input
                id={`close-from-${space.id}`}
                type="date"
                value={from}
                min={toInput(new Date())}
                max={toInput(addDays(new Date(), 365))}
                onChange={(e) => e.target.value && setFrom(e.target.value)}
                className="flex h-11 rounded-xl border border-input bg-background px-3 text-base"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor={`close-v-${space.id}`}>Keep it for one vehicle (optional)</Label>
              <Input
                id={`close-v-${space.id}`}
                placeholder="TS 09 AB 1234"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value.toUpperCase())}
                className="h-11 text-base tracking-wider"
                autoCapitalize="characters"
              />
              <p className="text-xs text-muted-foreground">
                Only this vehicle number can book the space while it is closed.
              </p>
            </div>

            <Button size="lg" className="h-12 w-full rounded-xl" disabled={busy} onClick={close}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Close space
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
