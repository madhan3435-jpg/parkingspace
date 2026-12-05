import { carSizeLabel } from "@/lib/spaceDetails";
import { useState } from "react";
import { format } from "date-fns";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { Loader2, Phone, User, CheckCircle2 } from "lucide-react";
import { BookingTimes, billedLabel, formatDuration, formatRupees, isFreeBooking, isMonthly, shortDate } from "@/lib/booking";
import { InOutTimes } from "./InOutTimes";
import { VerifiedTick } from "@/components/VerifiedTick";
import { formatVehicleNumber } from "./VehicleDetails";
import { ViewPassButton } from "./BookingPass";
import { RateBooking } from "@/components/rating/RateBooking";
import { OwnerExtension } from "./ExtensionPanel";
import { Extension, extensionUnpaid } from "@/lib/extensions";
import { MutualBookingCheck } from "./MutualBookingCheck";

export interface OwnerBooking extends BookingTimes {
  id: string;
  start_time: string;
  end_time: string;
  parking_spaces: { name: string; address: string } | null;
  profiles: { full_name: string | null; phone: string | null } | null;
  partner_rating?: { average: number; total: number } | null;
  /** Stars this Space Provider already gave for this booking */
  my_rating?: number | null;
  partner_verified?: boolean;
  vehicle_type?: string | null;
  vehicle_number?: string | null;
  car_size?: string | null;
  for_self?: boolean | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  seeker_self_checked?: boolean;
  provider_self_checked?: boolean;
}

interface Props {
  booking: OwnerBooking;
  onChanged: () => void;
  /** Latest "more time" request for this booking */
  extension?: Extension | null;
}

type CodeResult = { ok: boolean; message?: string; total_amount?: number; is_free?: boolean };

/** 4-box code entry + one button. Submits by itself when the 4th digit is typed. */
const CodeEntry = ({
  label, button, busy, onSubmit,
}: { label: string; button: string; busy: boolean; onSubmit: (code: string) => Promise<boolean> }) => {
  const [code, setCode] = useState("");
  const submit = async (value: string) => {
    if (value.length !== 4 || busy) return;
    const ok = await onSubmit(value);
    if (!ok) setCode("");
  };
  return (
    <div className="space-y-3 text-center">
      <p className="text-base font-semibold">{label}</p>
      <div className="flex justify-center">
        <InputOTP
          maxLength={4}
          value={code}
          onChange={setCode}
          onComplete={submit}
          inputMode="numeric"
          pattern="^[0-9]*$"
          disabled={busy}
          autoComplete="one-time-code"
        >
          <InputOTPGroup className="gap-2">
            {[0, 1, 2, 3].map((i) => (
              <InputOTPSlot key={i} index={i} className="h-14 w-12 rounded-lg border text-2xl font-bold first:rounded-l-lg last:rounded-r-lg" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </div>
      <Button size="lg" className="h-12 w-full rounded-xl" disabled={code.length !== 4 || busy} onClick={() => submit(code)}>
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{button}
      </Button>
    </div>
  );
};

export const OwnerBookingStep = ({ booking: b, onChanged, extension }: Props) => {
  const [busy, setBusy] = useState(false);
  const free = isFreeBooking(b);
  const monthly = isMonthly(b);
  const driverName = b.profiles?.full_name || "Space Seeker";
  // A friend or family member is parking: call them, not the account holder
  const phone = b.for_self === false ? (b.status === "pending" ? null : b.driver_phone) : b.profiles?.phone;

  const enterCode = async (fn: "owner_check_in" | "owner_check_out", code: string) => {
    setBusy(true);
    const { data, error } = await rpc(fn, { _booking_id: b.id, _code: code });
    setBusy(false);
    const result = data as CodeResult | null;
    if (error || !result?.ok) {
      toast({ title: "Code not accepted", description: error?.message ?? result?.message, variant: "destructive" });
      return false;
    }
    toast({
      title: fn === "owner_check_in" ? (monthly ? "Monthly pass started" : "Parking started") : "Parking finished",
      description: fn === "owner_check_in"
        ? monthly ? `Collect ${formatRupees(b.total_amount)} for the month.` : "In time saved."
        : result.is_free ? "Free parking. Nothing to collect." : `Collect ${formatRupees(result.total_amount ?? 0)} from the Space Seeker.`,
    });
    onChanged();
    return true;
  };

  const markPaid = async () => {
    setBusy(true);
    const { error } = await rpc("owner_mark_paid", { _booking_id: b.id });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Payment received", description: "The booking is complete." });
    onChanged();
  };

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-semibold flex items-center gap-1.5">
          <User className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="truncate">{driverName}</span>
          <VerifiedTick show={b.partner_verified} />
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {b.partner_rating ? `★ ${b.partner_rating.average} from ${b.partner_rating.total} rating${b.partner_rating.total > 1 ? "s" : ""}` : "No ratings yet"}
        </p>
        {b.vehicle_number && (
          <p className="mt-1 inline-block rounded-md border-2 border-foreground/80 bg-background px-1.5 py-0.5 text-xs font-bold tracking-wider">
            {b.vehicle_type === "bike" ? "Bike" : carSizeLabel(b.car_size) ?? "Car"} · {formatVehicleNumber(b.vehicle_number)}
          </p>
        )}
        {b.for_self === false && b.driver_name && (
          <p className="text-xs font-medium mt-1">Parking: {b.driver_name} (friend or family)</p>
        )}
        <p className="mt-1 text-xs font-medium text-foreground">{b.parking_spaces?.name}</p>
        {b.parking_spaces?.address && (
          <p className="text-xs text-muted-foreground">{b.parking_spaces.address}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {monthly
            ? `Monthly pass · ${formatRupees(b.total_amount)} · starts ${format(new Date(b.start_time), "d MMM")}`
            : `${format(new Date(b.start_time), "d MMM, h:mm a")} – ${format(new Date(b.end_time), "h:mm a")}`}
        </p>
      </div>
      {phone && b.status !== "completed" && (
        <Button asChild size="sm" variant="outline" className="h-9 rounded-lg shrink-0">
          <a href={`tel:${phone}`}><Phone className="mr-1.5 h-4 w-4" />Call</a>
        </Button>
      )}
    </div>
  );

  const extensionPanel = <OwnerExtension booking={b} extension={extension} onChanged={onChanged} />;
  const passButton = <ViewPassButton bookingId={b.id} className="h-11 w-full" />;

  if (b.status === "confirmed") {
    return (
      <Card className="border-primary/40">
        <CardContent className="p-5 space-y-5">
          {header}
          {extensionPanel}
          {!(b.seeker_self_checked && b.provider_self_checked) ? (
            <MutualBookingCheck bookingId={b.id} role="provider" seekerChecked={!!b.seeker_self_checked} providerChecked={!!b.provider_self_checked} onChanged={onChanged} />
          ) : (
          <>
          <CodeEntry
            label={monthly ? "Enter code to start the monthly pass" : "Enter code to start"}
            button={monthly ? "Start monthly pass" : "Start parking"}
            busy={busy}
            onSubmit={(code) => enterCode("owner_check_in", code)}
          />
          {new Date(b.start_time).getTime() > Date.now() && (
            <p className="text-xs text-center text-muted-foreground">
              Entering the code before the booked start time means you approve the early arrival.
            </p>
          )}
          <p className="text-xs text-center text-muted-foreground">Ask the Space Seeker for the 4-digit code in their app.</p>
          {!monthly && passButton}
          </>
          )}
        </CardContent>
      </Card>
    );
  }

  if (monthly && b.status === "active") {
    return (
      <Card className={b.paid_at ? "border-emerald-500/40" : "border-amber-500/50"}>
        <CardContent className="p-5 space-y-5">
          {header}
          {extensionPanel}
          {!b.paid_at ? (
            <>
              <div className="text-center space-y-1">
                <p className="text-3xl font-bold">Collect {formatRupees(b.total_amount)}</p>
                <p className="text-sm text-muted-foreground">For the month, by cash or UPI</p>
              </div>
              <Button size="lg" className="h-12 w-full rounded-xl" disabled={busy} onClick={markPaid}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                Got the money
              </Button>
            </>
          ) : (
            <div className="text-center space-y-1">
              <p className="text-2xl font-bold">Paid · valid till {shortDate(b.end_time)}</p>
              <p className="text-sm text-muted-foreground">They can come and go any time. No code needed.</p>
            </div>
          )}
          {b.paid_at && passButton}
        </CardContent>
      </Card>
    );
  }

  if (b.status === "active" && b.checked_in_at) {
    return (
      <Card className="border-blue-500/40">
        <CardContent className="p-5 space-y-5">
          {header}
          {extensionPanel}
          <div className="space-y-2">
            <InOutTimes inAt={b.checked_in_at} outAt={null} />
            <p className="text-center text-sm text-muted-foreground">
              {free ? "Free parking" : "The amount is worked out when you enter the leaving code."}
            </p>
          </div>
          <div className="border-t pt-5">
            <CodeEntry
              label="Enter code to finish"
              button="Finish parking"
              busy={busy}
              onSubmit={(code) => enterCode("owner_check_out", code)}
            />
          </div>
          {passButton}
        </CardContent>
      </Card>
    );
  }

  if (b.status === "completed" && !b.paid_at && !free) {
    return (
      <Card className="border-amber-500/50">
        <CardContent className="p-5 space-y-5">
          {header}
          {extensionPanel}
          <div className="text-center space-y-1">
            <p className="text-3xl font-bold">Collect {formatRupees(b.total_amount)}</p>
            <p className="text-sm text-muted-foreground">
              Cash or UPI
              {monthly ? " for the monthly pass" : b.checked_in_at && b.checked_out_at && `. Parked ${formatDuration(b.checked_in_at, b.checked_out_at)}, charged for ${billedLabel(b)}`}
            </p>
          </div>
          {!monthly && <InOutTimes inAt={b.checked_in_at} outAt={b.checked_out_at} />}
          <Button size="lg" className="h-12 w-full rounded-xl" disabled={busy} onClick={markPaid}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            Got the money
          </Button>
          {passButton}
        </CardContent>
      </Card>
    );
  }

  // A monthly pass that has ended, with an extension still to collect
  if (extensionUnpaid(extension)) {
    return (
      <Card className="border-amber-500/50">
        <CardContent className="p-5 space-y-5">
          {header}
          {extensionPanel}
          {passButton}
        </CardContent>
      </Card>
    );
  }

  return null;
};
