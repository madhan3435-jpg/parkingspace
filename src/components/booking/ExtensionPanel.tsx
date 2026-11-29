import { useState } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { CalendarPlus, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { BookingTimes, formatRupees, isMonthly, shortDate } from "@/lib/booking";
import { Extension, extensionLabel, extensionMore, extensionUnpaid } from "@/lib/extensions";

interface PanelBooking extends BookingTimes {
  id: string;
  end_time: string;
}

const HOURLY_CHOICES = [30, 60, 120];

const box = "rounded-2xl border p-4 text-center space-y-3";
const amberBox = `${box} border-amber-500/50 bg-amber-50 dark:bg-amber-950/30`;

/** Space Seeker: ask for more time, and see what happened to the request. */
export const DriverExtension = ({ booking: b, extension: e, onChanged }: { booking: PanelBooking; extension?: Extension | null; onChanged: () => void }) => {
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const monthly = isMonthly(b);

  // Hourly: once accepted or parked. Monthly: once started and paid.
  const canAsk = monthly ? b.status === "active" && !!b.paid_at : b.status === "confirmed" || b.status === "active";
  if (!canAsk && !extensionUnpaid(e)) return null;

  const ask = async (minutes?: number) => {
    setBusy(true);
    const { error } = await rpc("request_extension", { _booking_id: b.id, _minutes: minutes ?? null });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't send the request", description: error.message, variant: "destructive" });
      return;
    }
    setChoosing(false);
    toast({ title: "Request sent", description: "It counts once the Space Provider approves." });
    onChanged();
  };

  if (e?.status === "pending") {
    return (
      <div className={`${box} bg-muted/50`}>
        <p className="font-semibold">You asked for {extensionMore(e.extra_minutes)}</p>
        <p className="text-sm text-muted-foreground">Waiting for the Space Provider to approve.</p>
      </div>
    );
  }

  if (extensionUnpaid(e)) {
    return (
      <div className={amberBox}>
        <p className="text-xl font-bold">Pay {formatRupees(e!.total)} for the extra {extensionLabel(e!.extra_minutes)}</p>
        <p className="text-sm text-muted-foreground">
          Approved. Your pass now runs till {shortDate(e!.new_end_time ?? b.end_time)}. Pay the Space Provider by cash or UPI.
        </p>
      </div>
    );
  }

  const justDeclined = e?.status === "declined" && !!e.decided_at && Date.now() - new Date(e.decided_at).getTime() < 60 * 60 * 1000;
  const monthlyPrice = e ? e.total : Number(b.total_amount);

  return (
    <div className="space-y-3">
      {justDeclined && (
        <p className="text-center text-sm text-muted-foreground">The Space Provider couldn't give you more time.</p>
      )}
      {!monthly && e?.status === "approved" && b.status !== "completed" && (
        <p className="text-center text-sm font-medium text-emerald-700 dark:text-emerald-400">
          Extended. Booked till {format(new Date(b.end_time), "h:mm a")}.
        </p>
      )}
      {monthly ? (
        <Button size="lg" variant="outline" className="h-12 w-full rounded-xl" disabled={busy} onClick={() => ask()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarPlus className="mr-2 h-4 w-4" />}
          Ask for 30 more days ({formatRupees(monthlyPrice)})
        </Button>
      ) : !choosing ? (
        <Button size="lg" variant="outline" className="h-12 w-full rounded-xl" onClick={() => setChoosing(true)}>
          <Clock className="mr-2 h-4 w-4" />Ask for more time
        </Button>
      ) : (
        <div className={box}>
          <p className="font-semibold">How much more time?</p>
          <div className="grid grid-cols-3 gap-2">
            {HOURLY_CHOICES.map((m) => (
              <Button key={m} variant="outline" className="h-12 rounded-xl" disabled={busy} onClick={() => ask(m)}>
                +{extensionLabel(m)}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">The Space Provider has to approve. You still pay only for the time you park.</p>
          <button type="button" className="text-xs text-muted-foreground underline underline-offset-4" onClick={() => setChoosing(false)}>
            Not now
          </button>
        </div>
      )}
    </div>
  );
};

/** Space Provider: approve or decline a request, and collect for a monthly extension. */
export const OwnerExtension = ({ booking: b, extension: e, onChanged }: { booking: PanelBooking; extension?: Extension | null; onChanged: () => void }) => {
  const [busy, setBusy] = useState<"yes" | "no" | "paid" | null>(null);
  if (!e) return null;
  const monthly = isMonthly(b);

  const answer = async (approve: boolean) => {
    setBusy(approve ? "yes" : "no");
    const { data, error } = await rpc("answer_extension", { _extension_id: e.id, _approve: approve });
    setBusy(null);
    const result = data as { ok: boolean; message?: string } | null;
    if (error || !result?.ok) {
      toast({ title: "Couldn't save", description: error?.message ?? result?.message, variant: "destructive" });
    } else {
      toast({
        title: approve ? "Extension approved" : "Extension declined",
        description: approve
          ? monthly ? `Collect ${formatRupees(e.total)} for the extra 30 days.` : "The Space Seeker has been told."
          : "The Space Seeker has been told.",
      });
    }
    onChanged();
  };

  const markPaid = async () => {
    setBusy("paid");
    const { error } = await rpc("extension_mark_paid", { _extension_id: e.id });
    setBusy(null);
    if (error) {
      toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Payment received", description: "The extension is paid." });
    onChanged();
  };

  if (e.status === "pending") {
    const newEnd = new Date((monthly ? new Date(b.end_time).getTime() : Math.max(new Date(b.end_time).getTime(), Date.now())) + e.extra_minutes * 60000);
    return (
      <div className={amberBox}>
        <p className="text-lg font-bold">Asks for {extensionMore(e.extra_minutes)}</p>
        <p className="text-sm text-muted-foreground">
          {monthly
            ? `The pass would run till ${format(newEnd, "d MMM")}. You collect ${formatRupees(e.total)}.`
            : `They would stay till about ${format(newEnd, "h:mm a")}.`}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" className="h-12 rounded-xl" disabled={!!busy} onClick={() => answer(true)}>
            {busy === "yes" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Approve
          </Button>
          <Button size="lg" variant="outline" className="h-12 rounded-xl" disabled={!!busy} onClick={() => answer(false)}>
            {busy === "no" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Decline
          </Button>
        </div>
      </div>
    );
  }

  if (extensionUnpaid(e)) {
    return (
      <div className={amberBox}>
        <p className="text-2xl font-bold">Collect {formatRupees(e.total)}</p>
        <p className="text-sm text-muted-foreground">For the extra {extensionLabel(e.extra_minutes)}, by cash or UPI</p>
        <Button size="lg" className="h-12 w-full rounded-xl" disabled={!!busy} onClick={markPaid}>
          {busy === "paid" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
          Got the money
        </Button>
      </div>
    );
  }

  return null;
};
