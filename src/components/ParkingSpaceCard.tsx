import { tidyText } from "@/lib/utils";
import { parkingImage } from "@/lib/spaceImages";
import { memo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Car, Bike, Truck, MapPin, Shield, Zap, Phone, MessageCircle, Navigation, LogIn, UserPlus, CalendarCheck, Layers } from "lucide-react";
import { detailLabels } from "@/lib/spaceDetails";
import { BrandMark } from "@/components/Brand";
import { VerifiedTick } from "@/components/VerifiedTick";
import { CheckedBadge } from "@/components/CheckedBadge";
import { RatingLine } from "@/components/rating/RatingLine";
import type { RatingSummary } from "@/lib/ratings";

interface ParkingSpaceCardProps {
  space: {
    id: string;
    name: string;
    address: string;
    images?: string[] | null;
    car_capacity?: number;
    bike_capacity?: number;
    heavy_vehicle_capacity?: number | null;
    heavy_vehicle_rate?: number | null;
    total_slots?: number;
    available_slots?: number;
    is_covered?: boolean;
    has_cctv?: boolean;
    has_ev_charging?: boolean;
    hourly_rate?: number | null;
    min_hourly_rate?: number | null;
    max_hourly_rate?: number | null;
    parking_type?: string | null;
    owner_phone?: string | null;
    /** Kind of space, biggest car that fits, who sees the number (update 25) */
    space_kind?: string | null;
    max_car_size?: string | null;
    phone_visibility?: string | null;
    owner_verified?: boolean;
    owner_email_verified?: boolean;
    admin_checked?: boolean | null;
    /** undefined = not known, null = no ratings yet */
    rating?: RatingSummary | null;
    owner_name?: string | null;
    monthly_enabled?: boolean | null;
    monthly_price?: number | null;
    monthly_car_price?: number | null;
    monthly_bike_price?: number | null;
    latitude?: number;
    longitude?: number;
  };
  isLoggedIn: boolean;
  /** Hourly booking is off: show the price for 30 days instead of the hourly rate. */
  monthlyOnly?: boolean;
  selectedVehicle?: "any" | "car" | "bike" | "lorry";
  isSelected?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onCallOwner?: (phone: string, e: React.MouseEvent) => void;
  onChatOwner?: (e: React.MouseEvent) => void;
  onNavigate?: (e: React.MouseEvent) => void;
  variant?: "default" | "admin";
  showActions?: boolean;
}

const typeConfig: Record<string, { label: string; class: string }> = {
  free: { label: "Free", class: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  paid: { label: "Paid", class: "bg-primary/10 text-primary" },
  government: { label: "Govt", class: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  mall: { label: "Mall", class: "bg-purple-500/10 text-purple-600 dark:text-purple-400" },
  hotel: { label: "Hotel", class: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  highway: { label: "Highway", class: "bg-orange-500/10 text-orange-600 dark:text-orange-400" },
  restaurant: { label: "Restaurant", class: "bg-pink-500/10 text-pink-600 dark:text-pink-400" },
};

export const ParkingSpaceCard = memo(({
  space,
  isLoggedIn,
  monthlyOnly = false,
  selectedVehicle = "any",
  isSelected = false,
  onMouseEnter,
  onMouseLeave,
  onCallOwner,
  onChatOwner,
  onNavigate,
  variant = "default",
  showActions = true,
}: ParkingSpaceCardProps) => {
  const isAdmin = variant === "admin";
  const navigate = useNavigate();
  const tc = !monthlyOnly && space.parking_type ? typeConfig[space.parking_type] : null;
  const carMonthly = Number(space.monthly_car_price) || 0;
  const bikeMonthly = Number(space.monthly_bike_price) || 0;
  const hasMonthly = !!space.monthly_enabled && (carMonthly > 0 || bikeMonthly > 0);
  const vehicleLabels = [(space.car_capacity ?? 0) > 0 ? "Car" : "", (space.bike_capacity ?? 0) > 0 ? "Bike" : "", (space.heavy_vehicle_capacity ?? 0) > 0 ? "Lorry" : ""].filter(Boolean);
  const isCommercial = space.space_kind === "commercial";
  const canBook = !isCommercial && (!monthlyOnly || hasMonthly);
  const available = space.available_slots ?? 0;
  const total = space.total_slots ?? 0;
  const hasSlots = available > 0;
  const [loginOpen, setLoginOpen] = useState(false);
  const details = detailLabels(space, { cars: (space.car_capacity ?? 0) > 0 || (!((space.bike_capacity ?? 0) > 0) && !((space.heavy_vehicle_capacity ?? 0) > 0)) });
  const monthlyPrice = (vehicle: "car" | "bike") => vehicle === "car" ? carMonthly : bikeMonthly;
  const stopAction = (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
  const openDetails = () => {
    if (isLoggedIn) navigate(`/parking/${space.id}`);
    else setLoginOpen(true);
  };

  const card = (
    <div
      role={isLoggedIn ? "link" : "button"}
      tabIndex={0}
      onClick={openDetails}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDetails(); } }}
      className={`w-full min-w-0 max-w-full rounded-2xl border bg-card p-3.5 sm:p-4 transition-all duration-200 cursor-pointer ${isSelected ? "border-primary ring-2 ring-primary/30 shadow-md" : "border-border/70 shadow-sm hover:border-primary/40 hover:shadow-md"} ${isAdmin ? "bg-muted/50 border-border" : ""}`}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        <div className="h-[68px] w-[68px] sm:h-[76px] sm:w-[76px] rounded-xl flex-shrink-0 overflow-hidden bg-muted">
          <img src={parkingImage(space.images, space.car_capacity, space.bike_capacity)} alt={space.name} className="h-full w-full object-cover" loading="lazy" decoding="async" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 truncate text-base sm:text-lg font-bold leading-tight text-foreground flex items-center gap-1">
              <span className="truncate">{tidyText(space.name)}</span>
              <VerifiedTick show={space.owner_verified} />
            </h3>
            {isLoggedIn && !isAdmin && !isCommercial && total > 0 && (
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] sm:text-xs font-semibold ${hasSlots ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-destructive/10 text-destructive"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${hasSlots ? "bg-emerald-500" : "bg-destructive"}`} />
                {hasSlots ? `${available} / ${total} available` : "Full"}
              </span>
            )}
          </div>

          {isLoggedIn && space.owner_name && (
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground truncate">
              <span className="inline-flex items-center gap-1"><span aria-hidden="true">♙</span> Space Provider:</span>{" "}
              <span className="font-bold text-foreground">{space.owner_name}</span>{space.owner_email_verified && <span className="ml-1 inline-flex items-center rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">Email verified ✓</span>}
            </p>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">
            <MapPin className="inline h-3 w-3 mr-1 -mt-px" />{tidyText(space.address)}
          </p>
          {!isCommercial && details.length > 0 && (
            <p className="mt-1.5 text-[11px] sm:text-xs text-muted-foreground line-clamp-1">
              <Layers className="inline h-3 w-3 mr-1 -mt-px" />{details.join(" · ")}
            </p>
          )}
        </div>
      </div>

      {isLoggedIn && !isCommercial && hasMonthly && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["car", "bike"] as const).map((vehicle) => {
            const amount = monthlyPrice(vehicle);
            const Icon = vehicle === "car" ? Car : Bike;
            return (
              <div key={vehicle} className={`flex min-w-0 items-center gap-2 rounded-xl border p-2.5 ${vehicle === "car" ? "border-blue-500/30 bg-blue-500/[0.07]" : "border-emerald-500/30 bg-emerald-500/[0.07]"}`}>
                <Icon className={`h-5 w-5 shrink-0 ${vehicle === "car" ? "text-blue-500" : "text-emerald-500"}`} />
                <div className="min-w-0">
                  {amount > 0 ? (
                    <>
                      <p className={`truncate text-base sm:text-lg font-extrabold leading-tight ${vehicle === "car" ? "text-blue-500" : "text-emerald-500"}`}>₹{amount.toLocaleString("en-IN")}</p>
                      <p className="text-[10px] text-muted-foreground capitalize">{vehicle} / month</p>
                    </>
                  ) : <p className="text-xs text-muted-foreground">Not available</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isLoggedIn && !isCommercial && !hasMonthly && !monthlyOnly && (
        <div className="mt-3 rounded-xl border border-border/70 bg-muted/40 px-3 py-2">
          <p className="text-sm font-bold text-primary">{selectedVehicle === "lorry" ? (space.heavy_vehicle_rate ? `₹${space.heavy_vehicle_rate}` : space.hourly_rate ? `₹${space.hourly_rate}` : "Contact for price") : space.min_hourly_rate && space.max_hourly_rate ? `₹${space.min_hourly_rate}–₹${space.max_hourly_rate}` : space.hourly_rate ? `₹${space.hourly_rate}` : "Contact for price"} <span className="text-[10px] font-normal text-muted-foreground">/ hour</span></p>
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {monthlyOnly && hasMonthly && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            <CalendarCheck className="h-3 w-3" /> Monthly pass
          </span>
        )}
        {isCommercial && <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Location listing</span>}
        {!isCommercial && !hasMonthly && monthlyOnly && <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Contact provider</span>}
        {tc && <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${tc.class}`}>{tc.label}</span>}
        {space.has_cctv && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10px] text-muted-foreground"><Shield className="h-3 w-3"/> CCTV</span>}
        {space.has_ev_charging && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10px] text-muted-foreground"><Zap className="h-3 w-3"/> EV charging</span>}
        {isCommercial ? (
          <div className="ml-auto flex w-full min-w-0 max-w-full flex-wrap items-center justify-start gap-2 text-[11px] text-muted-foreground sm:w-auto sm:justify-end">
            {(space.car_capacity ?? 0) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1"><Car className="h-3.5 w-3.5" /> Car parking: <strong className="text-foreground">{space.car_capacity}</strong></span>}
            {(space.bike_capacity ?? 0) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1"><Bike className="h-3.5 w-3.5" /> Bike parking: <strong className="text-foreground">{space.bike_capacity}</strong></span>}
            {(space.heavy_vehicle_capacity ?? 0) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1"><Truck className="h-3.5 w-3.5" /> Lorry parking: <strong className="text-foreground">{space.heavy_vehicle_capacity}</strong></span>}
          </div>
        ) : (
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground">
            <Car className="h-3 w-3"/> {vehicleLabels.join(" · ")}
          </span>
        )}
      </div>

      {isLoggedIn && !isCommercial && <div className="mt-2 pt-2 border-t border-border/50"><RatingLine rating={space.rating} /></div>}

      {showActions && (
        <div className="mt-3 space-y-2.5">
          {isLoggedIn ? (
            <>
              {canBook && <Button className="h-11 w-full rounded-xl bg-gradient-primary text-sm font-bold shadow-sm" onClick={(e) => { stopAction(e); openDetails(); }}>
                <CalendarCheck className="mr-2 h-4 w-4" /> Book Parking
              </Button>}
              {!canBook && <Button variant="outline" className="h-11 w-full rounded-xl text-sm font-semibold" onClick={(e) => { stopAction(e); openDetails(); }}>View location & details</Button>}
              <div className={`grid gap-2 ${space.owner_phone ? "grid-cols-3" : "grid-cols-2"}`}>
                {space.owner_phone && (
                  <Button size="sm" variant="outline" className="h-10 rounded-xl px-1.5 text-xs" onClick={(e) => { stopAction(e); onCallOwner?.(space.owner_phone!, e); }}>
                    <Phone className="mr-1 h-3.5 w-3.5" />Call
                  </Button>
                )}
{!isCommercial && <Button size="sm" variant="outline" className="h-10 rounded-xl px-1.5 text-xs" onClick={(e) => { stopAction(e); onChatOwner?.(e); }}>
                  <MessageCircle className="mr-1 h-3.5 w-3.5" />Chat
                </Button>}
                <Button size="sm" variant="outline" className="h-10 rounded-xl px-1.5 text-xs" onClick={(e) => { stopAction(e); onNavigate?.(e); }}>
                  <Navigation className="mr-1 h-3.5 w-3.5" />Navigate
                </Button>
              </div>
            </>
          ) : (
            <Button size="sm" className="h-11 w-full rounded-xl text-xs" onClick={(e) => { stopAction(e); setLoginOpen(true); }}>
              <LogIn className="mr-1.5 h-3.5 w-3.5" /> Login for Details
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-full" onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      {card}
      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent className="sm:max-w-sm rounded-3xl">
          <DialogHeader className="text-center items-center">
            <div className="flex justify-center mb-3"><BrandMark size="lg" /></div>
            <DialogTitle className="font-display text-xl font-bold text-center">Unlock the full picture</DialogTitle>
            <DialogDescription className="text-center text-sm">Sign in to view live pricing, availability, and to reserve this spot.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2.5 mt-3">
            <Button asChild className="h-11 font-semibold rounded-xl bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity">
              <Link to="/login" onClick={() => setLoginOpen(false)}><LogIn className="mr-2 h-4 w-4" /> Sign In</Link>
            </Button>
            <Button variant="outline" asChild className="h-11 font-semibold rounded-xl">
              <Link to="/signup" onClick={() => setLoginOpen(false)}><UserPlus className="mr-2 h-4 w-4" /> Create Account</Link>
            </Button>
            <Button variant="ghost" onClick={() => setLoginOpen(false)} className="text-muted-foreground text-sm">Continue Browsing</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
});

ParkingSpaceCard.displayName = "ParkingSpaceCard";

export default ParkingSpaceCard;
