import { useState } from "react";
import { addDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { formatRupees } from "@/lib/booking";
import { CalendarRange, Loader2 } from "lucide-react";
import { useAppSettings } from "@/hooks/useAppSettings";

interface Props {
  parkingSpaceId: string;
  monthlyPrice: number;
  availableSlots: number;
  onBookingComplete?: () => void;
}

const toInput = (d: Date) => format(d, "yyyy-MM-dd");

/** Ask for a 30-day pass at a fixed price. */
export const MonthlyBookingForm = ({ parkingSpaceId, monthlyPrice, availableSlots, onBookingComplete }: Props) => {
  const today = new Date();
  const [start, setStart] = useState(toInput(today));
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { settings } = useAppSettings();

  const startDate = new Date(`${start}T00:00:00`);
  const endDate = addDays(startDate, 29);
  const fee = Math.round(monthlyPrice * settings.commissionPercent) / 100;
  const total = monthlyPrice + fee;

  const submit = async () => {
    setBusy(true);
    const { error } = await rpc("create_monthly_booking", { _parking_space_id: parkingSpaceId, _start_date: start });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't send the request", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Monthly pass request sent", description: "The space partner will accept it, then your arrival code appears in My Bookings." });
    onBookingComplete?.();
  };

  return (
    <Card>
      <CardContent className="p-5 space-y-5">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-amber-500" />
          <p className="font-semibold">Monthly pass</p>
        </div>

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
        </div>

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

        <Button size="lg" className="h-12 w-full rounded-xl" disabled={!agreed || busy || availableSlots < 1} onClick={submit}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {availableSlots < 1 ? "No free slot right now" : "Request monthly pass"}
        </Button>
      </CardContent>
    </Card>
  );
};
