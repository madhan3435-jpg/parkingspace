import { tidyText } from "@/lib/utils";
import { parkingImage } from "@/lib/spaceImages";
import { memo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Car, MapPin, Shield, Zap, Phone, MessageCircle, Navigation, LogIn, UserPlus } from "lucide-react";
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
  const tc = !monthlyOnly && space.parking_type ? typeConfig[space.parking_type] : null;
  const carMonthly = Number(space.monthly_car_price ?? (space.car_capacity || !space.bike_capacity ? space.monthly_price : 0)) || 0;
  const bikeMonthly = Number(space.monthly_bike_price ?? (space.bike_capacity ? space.monthly_price : 0)) || 0;
  const hasMonthly = !!space.monthly_enabled && (carMonthly > 0 || bikeMonthly > 0);
  const available = space.available_slots ?? 0;
  const total = space.total_slots ?? 0;
  const hasSlots = available > 0;
  const [loginOpen, setLoginOpen] = useState(false);
  // "Residential", "Covered", "Fits up to Sedan"
  const details = detailLabels(space, { cars: (space.car_capacity ?? 0) > 0 || !((space.bike_capacity ?? 0) > 0) });

  const price = monthlyOnly
    ? (hasMonthly ? [carMonthly > 0 ? `Car ₹${carMonthly.toLocaleString("en-IN")}` : "", bikeMonthly > 0 ? `Bike ₹${bikeMonthly.toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ") : null)
    : space.min_hourly_rate && space.max_hourly_rate
    ? `₹${space.min_hourly_rate}–${space.max_hourly_rate}`
    : space.hourly_rate
    ? `₹${space.hourly_rate}`
    : null;

  const card = (
    <div
      className={`
        rounded-2xl bg-card p-4 transition-all duration-200 cursor-pointer
        ${isSelected
          ? "ring-2 ring-primary shadow-md scale-[1.01]"
          : "shadow-sm hover:shadow-md border border-border/40"
        }
        ${isAdmin ? "bg-muted/50 border-border" : ""}
      `}
    >
      {/* Top row */}
      <div className="flex gap-4">
        {/* Thumbnail */}
        <div className="h-[72px] w-[72px] rounded-xl flex-shrink-0 overflow-hidden bg-muted">
          <img src={parkingImage(space.images, space.car_capacity, space.bike_capacity)} alt={space.name} className="h-full w-full object-cover" loading="lazy" decoding="async" />
        </div>

        {/* Details */}
        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-sm leading-snug text-foreground flex items-center gap-1 min-w-0">
              <span className="truncate">{tidyText(space.name)}</span>
              <VerifiedTick show={space.owner_verified} />
            </h3>
            {isLoggedIn && price && (
              <div className="flex-shrink-0 text-right">
                <span className="font-bold text-sm text-primary">{price}</span>
                <span className="text-[10px] block text-muted-foreground">{monthlyOnly ? "for 30 days" : "/hr"}</span>
              </div>
            )}
          </div>

          <p className="text-xs truncate text-muted-foreground mt-1">
            <MapPin className="inline h-3 w-3 mr-0.5 -mt-px" />
            {tidyText(space.address)}
          </p>
          {isLoggedIn && <RatingLine rating={space.rating} className="mt-1" />}
          {isLoggedIn && space.owner_name && (
            <p className="text-xs truncate text-muted-foreground mt-0.5">Space partner: <span className="font-medium text-foreground">{space.owner_name}</span></p>
          )}

          {isLoggedIn && !isAdmin && showActions && !space.owner_phone && (
            <p className="text-[11px] text-muted-foreground mt-0.5">Number shows after your request is accepted. You can chat now.</p>
          )}
          {details.length > 0 && (
            <p className="text-xs text-muted-foreground mt-0.5">{details.join(" · ")}</p>
          )}

          {/* Badges + Availability */}
          <div className="flex items-center justify-between mt-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <CheckedBadge show={space.admin_checked} small />
              {tc && (
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${tc.class}`}>{tc.label}</span>
              )}
              {monthlyOnly && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  {hasMonthly ? "Monthly pass" : "No monthly price yet"}
                </span>
              )}
              {!monthlyOnly && hasMonthly && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  Monthly: {[carMonthly > 0 ? `Car ₹${carMonthly.toLocaleString("en-IN")}` : "", bikeMonthly > 0 ? `Bike ₹${bikeMonthly.toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ")}
                </span>
              )}
              {space.has_cctv && <Shield className="h-3.5 w-3.5 text-muted-foreground/40" />}
              {space.has_ev_charging && <Zap className="h-3.5 w-3.5 text-muted-foreground/40" />}
            </div>

            {isLoggedIn && total > 0 && (
              hasSlots ? (
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-medium text-foreground">
                    {available}/{total}
                  </span>
                </div>
              ) : (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-destructive text-destructive-foreground shadow-sm uppercase tracking-wider">
                  Booked
                </span>
              )
            )}
          </div>
        </div>
      </div>

      {/* Action buttons */}
      {showActions && (
        <div className="flex gap-2.5 mt-3.5 pt-3.5 border-t border-border/30">
          {isLoggedIn ? (
            <>
              {space.owner_phone && (
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 h-10 text-xs rounded-xl px-2"
                  onClick={(e) => onCallOwner?.(space.owner_phone!, e)}
                >
                  <Phone className="h-3.5 w-3.5 mr-1.5" />
                  Call
                </Button>
              )}
              {onChatOwner && (
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 h-10 text-xs rounded-xl px-2"
                  onClick={(e) => onChatOwner(e)}
                >
                  <MessageCircle className="h-3.5 w-3.5 mr-1.5" />
                  Chat
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="flex-1 h-10 text-xs rounded-xl"
                onClick={(e) => onNavigate?.(e)}
              >
                <Navigation className="h-3.5 w-3.5 mr-1.5" />
                Navigate
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              className="w-full h-10 text-xs rounded-xl"
              onClick={(e) => { e.stopPropagation(); setLoginOpen(true); }}
            >
              <LogIn className="h-3.5 w-3.5 mr-1.5" />
              Login for Details
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      {isLoggedIn ? (
        <Link to={`/parking/${space.id}`}>{card}</Link>
      ) : (
        <div onClick={() => setLoginOpen(true)}>{card}</div>
      )}

      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent className="sm:max-w-sm rounded-3xl">
          <DialogHeader className="text-center items-center">
            <div className="flex justify-center mb-3">
              <BrandMark size="lg" />
            </div>
            <DialogTitle className="font-display text-xl font-bold text-center">Unlock the full picture</DialogTitle>
            <DialogDescription className="text-center text-sm">
              Sign in to view live pricing, availability, and to reserve this spot instantly.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2.5 mt-3">
            <Button asChild className="h-11 font-semibold rounded-xl bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity">
              <Link to="/login" onClick={() => setLoginOpen(false)}>
                <LogIn className="mr-2 h-4 w-4" /> Sign In
              </Link>
            </Button>
            <Button variant="outline" asChild className="h-11 font-semibold rounded-xl">
              <Link to="/signup" onClick={() => setLoginOpen(false)}>
                <UserPlus className="mr-2 h-4 w-4" /> Create Account
              </Link>
            </Button>
            <Button variant="ghost" onClick={() => setLoginOpen(false)} className="text-muted-foreground text-sm">
              Continue Browsing
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
});

ParkingSpaceCard.displayName = "ParkingSpaceCard";

export default ParkingSpaceCard;
