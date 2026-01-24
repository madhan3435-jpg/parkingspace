import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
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

const getParkingTypeBadge = (type: string | null | undefined) => {
  if (!type) return null;
  const typeColors: Record<string, string> = {
    free: "bg-success/10 text-success border-success/20",
    paid: "bg-primary/10 text-primary border-primary/20",
    government: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    mall: "bg-purple-500/10 text-purple-500 border-purple-500/20",
    hotel: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    highway: "bg-orange-500/10 text-orange-500 border-orange-500/20",
    restaurant: "bg-pink-500/10 text-pink-500 border-pink-500/20",
  };
  return (
    <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${typeColors[type] || ""}`}>
      {type.charAt(0).toUpperCase() + type.slice(1)}
    </Badge>
  );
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

  return (
    <div onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <Link to={`/parking/${space.id}`}>
        <Card
          className={`hover:shadow-md transition-all cursor-pointer ${
            isSelected ? "ring-2 ring-primary" : ""
          } ${isAdmin ? "bg-slate-800/50 border-slate-700" : ""}`}
        >
          <CardContent className="p-3">
            <div className="flex gap-3">
              {/* Left: Image/Icon - Fixed square */}
              <div className={`h-16 w-16 rounded-lg flex items-center justify-center flex-shrink-0 ${
                isAdmin ? "bg-slate-700" : "bg-muted"
              }`}>
                {space.images && space.images.length > 0 ? (
                  <img
                    src={space.images[0]}
                    alt={space.name}
                    className="h-full w-full object-cover rounded-lg"
                  />
                ) : (
                  <Car className={`h-6 w-6 ${isAdmin ? "text-slate-400" : "text-muted-foreground"}`} />
                )}
              </div>

              {/* Center: Details */}
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                {/* Name + Type Badge */}
                <div className="flex items-center gap-1.5 mb-0.5">
                  <h3 className={`font-semibold text-sm truncate ${isAdmin ? "text-slate-100" : ""}`}>
                    {space.name}
                  </h3>
                  {getParkingTypeBadge(space.parking_type)}
                </div>

                {/* Location */}
                <p className={`text-xs truncate mb-1 flex items-center ${
                  isAdmin ? "text-slate-400" : "text-muted-foreground"
                }`}>
                  <MapPin className="h-3 w-3 mr-1 flex-shrink-0" />
                  {space.address}
                </p>

                {/* Capacity in one line */}
                <div className="flex items-center gap-3 mb-1">
                  {(space.car_capacity || space.total_slots) ? (
                    <span className={`text-xs flex items-center gap-1 ${
                      isAdmin ? "text-slate-400" : "text-muted-foreground"
                    }`}>
                      <Car className="h-3 w-3" />
                      {space.car_capacity || space.total_slots} cars
                    </span>
                  ) : null}
                  {space.bike_capacity ? (
                    <span className={`text-xs flex items-center gap-1 ${
                      isAdmin ? "text-slate-400" : "text-muted-foreground"
                    }`}>
                      <Bike className="h-3 w-3" />
                      {space.bike_capacity} bikes
                    </span>
                  ) : null}
                </div>

                {/* Tags in one line */}
                <div className="flex gap-1 flex-wrap">
                  {space.is_covered && (
                    <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 h-5 ${
                      isAdmin ? "bg-slate-700 text-slate-300" : ""
                    }`}>
                      Covered
                    </Badge>
                  )}
                  {space.has_cctv && (
                    <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 h-5 ${
                      isAdmin ? "bg-slate-700 text-slate-300" : ""
                    }`}>
                      <Shield className="h-2.5 w-2.5 mr-0.5" />
                      CCTV
                    </Badge>
                  )}
                  {space.has_ev_charging && (
                    <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 h-5 ${
                      isAdmin ? "bg-slate-700 text-slate-300" : ""
                    }`}>
                      <Zap className="h-2.5 w-2.5 mr-0.5" />
                      EV
                    </Badge>
                  )}
                </div>
              </div>

              {/* Right: Price & Availability */}
              <div className="flex flex-col items-end justify-between flex-shrink-0 min-w-[80px]">
                {isLoggedIn ? (
                  <>
                    {/* Price */}
                    <div className="text-right">
                      {space.min_hourly_rate && space.max_hourly_rate ? (
                        <div>
                          <span className={`font-bold text-sm ${isAdmin ? "text-emerald-400" : "text-primary"}`}>
                            ₹{space.min_hourly_rate}-{space.max_hourly_rate}
                          </span>
                          <span className={`text-[10px] ${isAdmin ? "text-slate-400" : "text-muted-foreground"}`}>/hr</span>
                        </div>
                      ) : space.hourly_rate ? (
                        <div>
                          <span className={`font-bold text-sm ${isAdmin ? "text-emerald-400" : "text-primary"}`}>
                            ₹{space.hourly_rate}
                          </span>
                          <span className={`text-[10px] ${isAdmin ? "text-slate-400" : "text-muted-foreground"}`}>/hr</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Availability */}
                    {space.available_slots !== undefined && space.total_slots !== undefined && (
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <span className={`inline-flex h-2 w-2 rounded-full ${
                          space.available_slots > 0 ? "bg-success" : "bg-destructive"
                        }`} />
                        <span className={`text-xs ${isAdmin ? "text-slate-300" : ""}`}>
                          {space.available_slots}/{space.total_slots}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <Link
                    to="/login"
                    className="text-xs text-primary hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Login
                  </Link>
                )}
              </div>
            </div>

            {/* Action Buttons - Bottom */}
            {showActions && (
              <div className="flex gap-2 mt-2 pt-2 border-t border-border/50">
                {isLoggedIn ? (
                  <>
                    {space.owner_phone ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className={`flex-1 h-8 text-xs ${isAdmin ? "border-slate-600 text-slate-200 hover:bg-slate-700" : ""}`}
                        onClick={(e) => onCallOwner?.(space.owner_phone!, e)}
                      >
                        <Phone className="h-3.5 w-3.5 mr-1.5" />
                        Call
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className={`flex-1 h-8 text-xs ${isAdmin ? "border-slate-600 text-slate-200 hover:bg-slate-700" : ""}`}
                        onClick={(e) => onChatOwner?.(e)}
                      >
                        <MessageCircle className="h-3.5 w-3.5 mr-1.5" />
                        Chat
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className={`flex-1 h-8 text-xs ${isAdmin ? "border-slate-600 text-slate-200 hover:bg-slate-700" : ""}`}
                      onClick={(e) => onNavigate?.(e)}
                    >
                      <Navigation className="h-3.5 w-3.5 mr-1.5" />
                      Navigate
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="default"
                    className="w-full h-8 text-xs"
                    asChild
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Link to="/login">Login for Details</Link>
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </Link>
    </div>
  );
};

export default ParkingSpaceCard;
