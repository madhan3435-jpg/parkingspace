import { carSizeLabel } from "@/lib/spaceDetails";
import { tidyText } from "@/lib/utils";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, MapPin, Navigation, Phone, CheckCircle2, Hourglass, CalendarRange } from "lucide-react";
import { RateBooking } from "@/components/rating/RateBooking";
import { BookingTimes, billedLabel, formatDuration, formatRupees, isFreeBooking, isMonthly, shortDate } from "@/lib/booking";
import { InOutTimes } from "./InOutTimes";
import { VerifiedTick } from "@/components/VerifiedTick";
import { formatVehicleNumber } from "./VehicleDetails";
import { SpacePartnerLine } from "./SpacePartnerLine";
import { ViewPassButton } from "./BookingPass";
import { DriverExtension } from "./ExtensionPanel";
import { Extension } from "@/lib/extensions";
import { MutualBookingCheck } from "./MutualBookingCheck";

export interface DriverBooking extends BookingTimes {
  id: string;
  vehicle_type?: string | null;
  vehicle_number?: string | null;
  car_size?: string | null;
  for_self?: boolean | null;
  driver_name?: string | null;
  seeker_self_checked?: boolean;
  provider_self_checked?: boolean;
  start_time: string;
  end_time: string;
  vehicle_count: number | null;
  /** The listing price, when the Space Seeker offered a different one */
  listed_amount?: number | null;
  parking_spaces: { id: string; owner_id?: string; name: string; address: string; latitude: number; longitude: number } | null;
}

interface Props {
  booking: DriverBooking;
  code: string | null;
  ownerPhone: string | null;
  /** Space Provider's name (shown before and after accepting) */
  ownerName?: string | null;
  onCancel: (id: string) => void;
  /** Stars already given for this booking (null = not rated yet) */
  ratedStars?: number | null;
  /** Space Provider has the admin's verified badge */
  ownerVerified?: boolean;
  /** Latest "more time" request for this booking */
  extension?: Extension | null;
  /** Reload after a request is sent */
  onChanged?: () => void;
}

/** The big code the driver reads out to the owner. */
const BigCode = ({ code }: { code: string | null }) => (
  <div
    className="mx-auto w-fit rounded-2xl border-2 border-primary/40 bg-primary/5 px-6 py-4"
    aria-label={code ? `Code ${code.split("").join(" ")}` : "Loading code"}
  >
    {code ? (
      <span className="block text-5xl sm:text-6xl font-bold tabular-nums tracking-[0.25em] pl-[0.25em] text-foreground">
        {code}
      </span>
    ) : (
      <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
    )}
  </div>
);

export const DriverBookingStep = ({ booking: b, code, ownerPhone, ownerName, onCancel, ratedStars, ownerVerified, extension, onChanged }: Props) => {
  const space = b.parking_spaces;
  const free = isFreeBooking(b);
  const monthly = isMonthly(b);
  const directions = space
    ? `https://www.google.com/maps/dir/?api=1&destination=${space.latitude},${space.longitude}`
    : null;
  const offered = monthly && b.listed_amount != null && Number(b.listed_amount) !== Number(b.total_amount);
  const passButton = <ViewPassButton bookingId={b.id} className="h-12 w-full" />;
  const extensionPanel = <DriverExtension booking={b} extension={extension} onChanged={onChanged ?? (() => undefined)} />;

  const header = (
    <div className="min-w-0">
      {space ? (
        <span className="flex items-center gap-1.5 min-w-0">
          <Link to={`/parking/${space.id}`} className="font-semibold hover:text-primary line-clamp-1">
            {tidyText(space.name)}
          </Link>
          <VerifiedTick show={ownerVerified} />
        </span>
      ) : (
        <p className="font-semibold text-muted-foreground">Listing no longer available</p>
      )}
      {space?.address && (
        <p className="text-xs text-muted-foreground flex items-start gap-1 mt-0.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 mt-px" />
          <span className="line-clamp-2">{tidyText(space.address)}</span>
        </p>
      )}
      {monthly && (
        <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
          <CalendarRange className="h-3 w-3" /> Monthly pass · {formatRupees(b.total_amount)}{extension?.status === "approved" && extension.paid_at ? " in all" : ""}
        </p>
      )}
      {offered && b.status === "pending" && (
        <p className="mt-1 text-xs text-muted-foreground">Your offer. The listed price is {formatRupees(Number(b.listed_amount))}.</p>
      )}
      <p className="text-xs text-muted-foreground mt-1">
        {monthly ? "Starts " : ""}{format(new Date(b.start_time), monthly ? "d MMM" : "d MMM, h:mm a")}
        {!monthly && b.status !== "completed" && ` – ${format(new Date(b.end_time), "h:mm a")}`}
        {(b.vehicle_count ?? 1) > 1 && `, ${b.vehicle_count} vehicles`}
      </p>
      {b.vehicle_number && (
        <p className="text-xs text-muted-foreground mt-0.5">
          {b.vehicle_type === "bike" ? "Bike" : carSizeLabel(b.car_size) ?? "Car"} {formatVehicleNumber(b.vehicle_number)}
          {b.for_self === false && b.driver_name ? ` · for ${b.driver_name}` : ""}
        </p>
      )}
      {space && b.status !== "cancelled" && (
        <div className="mt-3">
          <SpacePartnerLine
            name={ownerName}
            phone={ownerPhone}
            verified={ownerVerified}
            compact
            note={b.status === "pending" ? "The number shows here after your request is accepted." : undefined}
          />
        </div>
      )}
    </div>
  );

  const canCancel = b.status === "pending" ||
    (b.status === "confirmed" && Date.now() < new Date(b.start_time).getTime());
  const cancelLink = canCancel ? (
    <button
      type="button"
      onClick={() => onCancel(b.id)}
      className="mx-auto block text-xs text-muted-foreground underline underline-offset-4 hover:text-destructive"
    >
      Cancel booking
    </button>
  ) : null;

  // 1. Waiting for the owner
  if (b.status === "pending") {
    return (
      <Card>
        <CardContent className="p-5 space-y-5">
          {header}
          <div className="text-center space-y-2 py-2">
            <Hourglass className="h-8 w-8 mx-auto text-amber-500" />
            <p className="text-lg font-semibold">Waiting for Space Provider to confirm</p>
            <p className="text-sm text-muted-foreground">
              {offered ? "They can accept or decline your offer. " : ""}You'll get your arrival code here once they accept.
            </p>
          </div>
          {cancelLink}
        </CardContent>
      </Card>
    );
  }

  // 2. Confirmed: show the arrival code
  if (b.status === "confirmed") {
    return (
      <Card className="border-primary/40">
        <CardContent className="p-5 space-y-5">
          {header}
          <div className="text-center space-y-3 border-t pt-5">
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Booking confirmed</p>
            {!(b.seeker_self_checked && b.provider_self_checked) ? (
              <MutualBookingCheck bookingId={b.id} role="seeker" seekerChecked={!!b.seeker_self_checked} providerChecked={!!b.provider_self_checked} onChanged={onChanged ?? (() => undefined)} />
            ) : (
              <>
                <BigCode code={code} />
                <p className="text-base font-semibold">{monthly ? "Show this on your first day" : "Show this to the Space Provider when you arrive"}</p>
                <p className="text-xs text-muted-foreground">{monthly ? "Your 30 days start when the Space Provider enters it. After that, no code is needed." : "Parking time starts when the Space Provider enters it."}</p>
              </>
            )}
          </div>
          {extensionPanel}
          <div className={`grid gap-2 ${directions ? "grid-cols-2" : ""}`}>
            {directions && (
              <Button asChild size="lg" className="h-12 rounded-xl">
                {/* Same tab on purpose: a new tab opens blank on iPhone */}
                <a href={directions}>
                  <Navigation className="mr-2 h-4 w-4" />Directions
                </a>
              </Button>
            )}
            {!monthly && passButton}
          </div>
          {cancelLink}
        </CardContent>
      </Card>
    );
  }

  // Monthly pass running
  if (monthly && b.status === "active") {
    return (
      <Card className={b.paid_at ? "border-emerald-500/40" : "border-amber-500/50"}>
        <CardContent className="p-5 space-y-5">
          {header}
          {!b.paid_at ? (
            <div className="text-center space-y-2 py-1">
              <p className="text-3xl font-bold">Pay {formatRupees(b.total_amount)} for the month</p>
              <p className="text-sm text-muted-foreground">Cash or UPI to the Space Provider. Pay in the app: coming soon.</p>
            </div>
          ) : (
            <div className="text-center space-y-2 py-1">
              <CheckCircle2 className="h-9 w-9 mx-auto text-emerald-600" />
              <p className="text-2xl font-bold">Valid till {shortDate(b.end_time)}</p>
              <p className="text-sm text-muted-foreground">Come and go any time. No code needed.</p>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-muted p-3">
              <dt className="text-xs text-muted-foreground">Started</dt>
              <dd className="mt-0.5 text-lg font-bold">{b.checked_in_at ? shortDate(b.checked_in_at) : "–"}</dd>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dt className="text-xs text-muted-foreground">Ends</dt>
              <dd className="mt-0.5 text-lg font-bold">{shortDate(b.end_time)}</dd>
            </div>
          </dl>
          {extensionPanel}
          {b.paid_at && passButton}
        </CardContent>
      </Card>
    );
  }

  // Monthly pass over
  if (monthly && b.status === "completed") {
    return (
      <Card className={b.paid_at ? "" : "border-amber-500/50"}>
        <CardContent className="p-5 space-y-4">
          {header}
          <div className="text-center space-y-2 py-1">
            <p className="text-xl font-bold">Monthly pass ended {shortDate(b.end_time)}</p>
            {!b.paid_at && <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">Payment of {formatRupees(b.total_amount)} is still due</p>}
          </div>
          {extensionPanel}
          {space && (
            <Button asChild size="lg" className="h-12 w-full rounded-xl">
              <Link to={`/parking/${space.id}?plan=monthly`}>Book next month</Link>
            </Button>
          )}
          {b.paid_at && passButton}
          <div className="border-t pt-4">
            <RateBooking bookingId={b.id} title="How was this space?" given={ratedStars} />
          </div>
        </CardContent>
      </Card>
    );
  }

  // 3. Parked: in time + leaving code (no running timer)
  if (b.status === "active" && b.checked_in_at) {
    return (
      <Card className="border-blue-500/40">
        <CardContent className="p-5 space-y-5">
          {header}
          <div className="space-y-2">
            <InOutTimes inAt={b.checked_in_at} outAt={null} />
            <p className="text-center text-sm text-muted-foreground">
              {free ? "Free parking" : `${formatRupees(Number(b.hourly_total ?? 0))}/hr. You'll see the total when you leave.`}
            </p>
          </div>
          <div className="text-center space-y-3 border-t pt-5">
            <BigCode code={code} />
            <p className="text-base font-semibold">Show this code when you leave</p>
          </div>
          {extensionPanel}
          {passButton}
        </CardContent>
      </Card>
    );
  }

  // 4. Finished
  const parkedFor = b.checked_in_at && b.checked_out_at ? formatDuration(b.checked_in_at, b.checked_out_at) : null;

  if (free) {
    return (
      <Card className="border-emerald-500/40">
        <CardContent className="p-5 space-y-4">
          {header}
          <div className="text-center space-y-2 py-2">
            <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-600" />
            <p className="text-xl font-bold">Free parking — you're done</p>
            {parkedFor && <p className="text-sm text-muted-foreground">Parked {parkedFor}</p>}
          </div>
          <InOutTimes inAt={b.checked_in_at} outAt={b.checked_out_at} />
          {passButton}
          <div className="border-t pt-4">
            <RateBooking bookingId={b.id} title="How was this space?" given={ratedStars} />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!b.paid_at) {
    return (
      <Card className="border-amber-500/50">
        <CardContent className="p-5 space-y-4">
          {header}
          <div className="text-center space-y-2 py-2">
            <p className="text-3xl font-bold">Pay {formatRupees(b.total_amount)} to the Space Provider</p>
            <p className="text-sm text-muted-foreground">
              Cash or UPI{parkedFor && `. Parked ${parkedFor}, charged for ${billedLabel(b)}`}.
            </p>
            <p className="text-xs text-muted-foreground/80">Pay in the app: coming soon</p>
          </div>
          <InOutTimes inAt={b.checked_in_at} outAt={b.checked_out_at} />
          {passButton}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-5 space-y-4">
        {header}
        <div className="text-center space-y-2 py-2">
          <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-600" />
          <p className="text-xl font-bold">Paid {formatRupees(b.total_amount)} — you're done</p>
        </div>
        <InOutTimes inAt={b.checked_in_at} outAt={b.checked_out_at} />
        {passButton}
        <div className="border-t pt-4">
          <RateBooking bookingId={b.id} title="How was this space?" given={ratedStars} />
        </div>
      </CardContent>
    </Card>
  );
};
