import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Car, Bike, MapPin, Shield, Zap, Phone, MessageCircle, Navigation } from "lucide-react";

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
    latitude?: number;
    longitude?: number;
  };
  isLoggedIn: boolean;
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

export const ParkingSpaceCard = ({
  space,
  isLoggedIn,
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
  const tc = space.parking_type ? typeConfig[space.parking_type] : null;
  const available = space.available_slots ?? 0;
  const total = space.total_slots ?? 0;
  const hasSlots = available > 0;

  const price = space.min_hourly_rate && space.max_hourly_rate
    ? `₹${space.min_hourly_rate}–${space.max_hourly_rate}`
    : space.hourly_rate
    ? `₹${space.hourly_rate}`
    : null;

  return (
    <div onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <Link to={`/parking/${space.id}`}>
        <div
          className={`
            rounded-2xl bg-card p-4 transition-shadow duration-150 cursor-pointer will-change-[transform,box-shadow]
            ${isSelected ? "ring-2 ring-primary shadow-lg" : "shadow-sm hover:shadow-md"}
            ${isAdmin ? "bg-muted/50 border border-border" : "border border-border/20"}
          `}
        >
          {/* Top row: Image + Info + Price */}
          <div className="flex gap-3">
            {/* Thumbnail */}
            <div className={`h-20 w-20 rounded-xl flex-shrink-0 overflow-hidden ${isAdmin ? "bg-slate-700" : "bg-muted"}`}>
              {space.images && space.images.length > 0 ? (
                <img src={space.images[0]} alt={space.name} className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="h-full w-full flex items-center justify-center">
                  <Car className={`h-7 w-7 ${isAdmin ? "text-slate-400" : "text-muted-foreground/50"}`} />
                </div>
              )}
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
              {/* Name */}
              <div className="flex items-start justify-between gap-2">
                <h3 className={`font-semibold text-sm leading-tight truncate ${isAdmin ? "text-slate-100" : "text-foreground"}`}>
                  {space.name}
                </h3>
                {/* Price — top right */}
                {isLoggedIn && price && (
                  <div className="flex-shrink-0 text-right">
                    <span className={`font-bold text-sm ${isAdmin ? "text-emerald-400" : "text-primary"}`}>{price}</span>
                    <span className={`text-[10px] ${isAdmin ? "text-slate-400" : "text-muted-foreground"}`}>/hr</span>
                  </div>
                )}
              </div>

              {/* Address */}
              <p className={`text-xs truncate mt-0.5 ${isAdmin ? "text-slate-400" : "text-muted-foreground"}`}>
                <MapPin className="inline h-3 w-3 mr-0.5 -mt-px" />
                {space.address}
              </p>

              {/* Bottom row: badges + availability */}
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {tc && (
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${tc.class}`}>{tc.label}</span>
                  )}
                  {/* Amenity icons — minimal */}
                  {space.has_cctv && <Shield className="h-3.5 w-3.5 text-muted-foreground/60" />}
                  {space.has_ev_charging && <Zap className="h-3.5 w-3.5 text-muted-foreground/60" />}
                  {space.is_covered && (
                    <span className="text-[10px] text-muted-foreground/60 font-medium">Covered</span>
                  )}
                </div>

                {/* Availability dot */}
                {isLoggedIn && total > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${hasSlots ? "bg-emerald-500" : "bg-destructive"}`} />
                    <span className={`text-xs font-medium ${isAdmin ? "text-slate-300" : "text-foreground"}`}>
                      {available}/{total}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          {showActions && (
            <div className="flex gap-2 mt-3 pt-3 border-t border-border/30">
              {isLoggedIn ? (
                <>
                  {space.owner_phone ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 h-8 text-xs rounded-xl border-border/50"
                      onClick={(e) => onCallOwner?.(space.owner_phone!, e)}
                    >
                      <Phone className="h-3.5 w-3.5 mr-1" />
                      Call
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 h-8 text-xs rounded-xl border-border/50"
                      onClick={(e) => onChatOwner?.(e)}
                    >
                      <MessageCircle className="h-3.5 w-3.5 mr-1" />
                      Chat
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 h-8 text-xs rounded-xl border-border/50"
                    onClick={(e) => onNavigate?.(e)}
                  >
                    <Navigation className="h-3.5 w-3.5 mr-1" />
                    Navigate
                  </Button>
                </>
              ) : (
                <Button size="sm" className="w-full h-8 text-xs rounded-xl" asChild onClick={(e) => e.stopPropagation()}>
                  <Link to="/login">Login for Details</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </Link>
    </div>
  );
};

export default ParkingSpaceCard;
