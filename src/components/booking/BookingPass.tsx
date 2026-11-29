import { tidyText } from "@/lib/utils";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, MapPin, Navigation, Ticket } from "lucide-react";
import { rpc } from "@/lib/rpc";
import { formatMinutes, formatRupees } from "@/lib/booking";
import { formatVehicleNumber } from "./VehicleDetails";
import { formatPhone } from "@/lib/spacePartner";

interface Pass {
  id: string;
  booking_type: "hourly" | "monthly";
  status: "confirmed" | "active" | "completed";
  vehicle_type: "car" | "bike";
  vehicle_number: string | null;
  for_self: boolean | null;
  driver_name: string | null;
  start_time: string;
  end_time: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  paid_at: string | null;
  total_amount: number;
  hourly_total: number | null;
  fee_percent: number | null;
  is_free: boolean | null;
  space_name: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  car_partner_name: string | null;
  space_partner_name: string | null;
  space_partner_phone?: string | null;
  extended: boolean;
}

const day = (iso: string) => format(new Date(iso), "d MMM yyyy");
const time = (iso: string) => format(new Date(iso), "h:mm a");
const dayTime = (iso: string) => format(new Date(iso), "d MMM, h:mm a");

const Field = ({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={className}>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 font-semibold leading-snug">{children}</dd>
  </div>
);

const statusLabel = (p: Pass) => {
  if (p.status === "confirmed") return "Accepted";
  if (p.status === "completed") return "Finished";
  return p.booking_type === "monthly" ? "Running" : "Parked";
};

/** What the pass says about time and money */
const describe = (p: Pass) => {
  const monthly = p.booking_type === "monthly";
  if (monthly) {
    const from = p.checked_in_at ?? p.start_time;
    const days = Math.round((new Date(p.end_time).getTime() - new Date(from).getTime()) / 86400000);
    return {
      bookedFor: `${days} days`,
      when: `${format(new Date(from), "d MMM")} – ${day(p.end_time)}`,
      checkIn: p.checked_in_at ? dayTime(p.checked_in_at) : "Not yet",
      checkOutLabel: "Valid till",
      checkOut: p.checked_in_at ? day(p.end_time) : "30 days from check-in",
      amountLabel: p.paid_at ? "Paid" : "To pay",
      amount: formatRupees(p.total_amount),
    };
  }
  const minutes = Math.round((new Date(p.end_time).getTime() - new Date(p.start_time).getTime()) / 60000);
  const free = !!p.is_free;
  const ratePerHour = Number(p.hourly_total ?? 0) * (1 + Number(p.fee_percent ?? 0) / 100);
  return {
    bookedFor: formatMinutes(minutes),
    when: `${day(p.start_time)}, ${time(p.start_time)} – ${time(p.end_time)}`,
    checkIn: p.checked_in_at ? dayTime(p.checked_in_at) : "Not yet",
    checkOutLabel: "Check-out",
    checkOut: p.checked_out_at ? dayTime(p.checked_out_at) : "Not yet",
    amountLabel: free ? "Price" : p.status === "completed" ? (p.paid_at ? "Paid" : "To pay") : "Price",
    amount: free ? "Free" : p.status === "completed" ? formatRupees(p.total_amount) : `${formatRupees(ratePerHour)} an hour`,
  };
};

const PassBody = ({ pass: p }: { pass: Pass }) => {
  const d = describe(p);
  const maps = p.latitude != null && p.longitude != null
    ? `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`
    : null;

  return (
    <div className="overflow-hidden rounded-3xl bg-card text-card-foreground shadow-xl">
      {/* Top: what kind of pass, and where it stands */}
      <div className="flex items-center justify-between gap-3 bg-[#0F1A2E] py-4 pl-5 pr-14 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <p className="text-xs text-white/60">TheParkingSpace</p>
            <p className="text-lg font-bold leading-tight">{p.booking_type === "monthly" ? "Monthly pass" : "Parking pass"}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#FFB547] px-3 py-1 text-xs font-bold text-[#0F1A2E]">{statusLabel(p)}</span>
      </div>

      {/* The vehicle and the two people */}
      <div className="px-5 pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="rounded-lg border-2 border-foreground px-3 py-1.5 text-xl font-extrabold tracking-[0.12em]">
            {formatVehicleNumber(p.vehicle_number) || "No number"}
          </p>
          <p className="text-sm font-semibold text-muted-foreground">{p.vehicle_type === "bike" ? "Bike" : "Car"}</p>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
          <Field label="Space Seeker">
            {p.car_partner_name || "Space Seeker"}
            {p.for_self === false && p.driver_name && (
              <span className="block text-xs font-normal text-muted-foreground">Parking: {p.driver_name}</span>
            )}
          </Field>
          <Field label="Space Provider">
            {p.space_partner_name || "Space Provider"}
            {p.space_partner_phone && (
              <a href={`tel:${p.space_partner_phone}`} className="block text-sm font-medium text-primary tabular-nums">
                {formatPhone(p.space_partner_phone)}
              </a>
            )}
          </Field>
        </dl>
      </div>

      {/* Tear line */}
      <div className="relative my-5" aria-hidden>
        <div className="border-t-2 border-dashed border-border" />
        <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-black/80" />
        <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-black/80" />
      </div>

      {/* Time, place, money */}
      <div className="px-5 pb-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Field label="Booked for" className="col-span-2">
            <span className="text-2xl font-extrabold">{d.bookedFor}</span>
            {p.extended && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">Extended</span>}
            <span className="mt-0.5 block text-sm font-medium text-muted-foreground">{d.when}</span>
          </Field>
          <Field label="Check-in">{d.checkIn}</Field>
          <Field label={d.checkOutLabel}>{d.checkOut}</Field>
          <Field label="Place" className="col-span-2">
            {p.space_name || "Parking space"}
            {p.address && (
              <span className="mt-0.5 flex items-start gap-1 text-sm font-normal text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{tidyText(p.address)}
              </span>
            )}
          </Field>
          <Field label={d.amountLabel}>{d.amount}</Field>
          <Field label="Pass number"><span className="tabular-nums">{p.id.slice(0, 8).toUpperCase()}</span></Field>
        </dl>
        {maps && (
          <Button asChild size="lg" variant="outline" className="mt-5 h-12 w-full rounded-xl">
            {/* Same tab on purpose: a new tab opens blank on iPhone */}
            <a href={maps}><Navigation className="mr-2 h-4 w-4" />Open location in Maps</a>
          </Button>
        )}
      </div>
    </div>
  );
};

/** The pass for one accepted booking. Both partners see the same pass. */
export const BookingPassDialog = ({ bookingId, onClose }: { bookingId: string | null; onClose: () => void }) => {
  const [pass, setPass] = useState<Pass | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;
    setPass(null);
    setError(null);
    rpc("get_booking_pass", { _booking_id: bookingId }).then(({ data, error: e }: { data: Pass | null; error: { message: string } | null }) => {
      if (cancelled) return;
      if (e || !data) setError(e?.message ?? "Couldn't open the pass");
      else setPass({ ...data, total_amount: Number(data.total_amount) });
    });
    return () => { cancelled = true; };
  }, [bookingId]);

  return (
    <Dialog open={!!bookingId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-2rem)] max-w-sm overflow-y-auto rounded-3xl border-0 bg-transparent p-0 shadow-none [&>button]:right-3 [&>button]:top-3 [&>button]:rounded-full [&>button]:bg-white/15 [&>button]:p-1.5 [&>button]:text-white [&>button]:opacity-100">
        <DialogTitle className="sr-only">Booking pass</DialogTitle>
        <DialogDescription className="sr-only">Details of this booking for the Space Seeker and the Space Provider.</DialogDescription>
        {pass ? (
          <PassBody pass={pass} />
        ) : (
          <div className="flex min-h-[220px] items-center justify-center rounded-3xl bg-card p-8 text-center">
            {error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

/** "View pass" button that opens the pass for this booking. */
export const ViewPassButton = ({ bookingId, className = "" }: { bookingId: string; className?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className={`rounded-xl ${className}`} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        <Ticket className="mr-2 h-4 w-4" />View pass
      </Button>
      <BookingPassDialog bookingId={open ? bookingId : null} onClose={() => setOpen(false)} />
    </>
  );
};
