import { tidyText } from "@/lib/utils";
import { defaultParkingImage } from "@/lib/spaceImages";
import { useVerifiedIds } from "@/lib/verified";
import { VerifiedTick } from "@/components/VerifiedTick";
import { CheckedBadge } from "@/components/CheckedBadge";
import { RatingLine } from "@/components/rating/RatingLine";
import { useSpaceRatings } from "@/lib/ratings";
import { useState, useEffect, useMemo } from "react";
import { GOOGLE_MAPS_LIBRARIES } from "@/lib/mapLibraries";
import { useParams, useNavigate, Link, useSearchParams, useLocation } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { BookingForm } from "@/components/BookingForm";
import { MonthlyBookingForm } from "@/components/booking/MonthlyBookingForm";
import { formatRupees } from "@/lib/booking";
import { closureState } from "@/components/owner/SpaceClosure";
import { useSpacePartners, formatPhone } from "@/lib/spacePartner";
import { format as formatDate } from "date-fns";
import { useAppSettings } from "@/hooks/useAppSettings";
import { carSizeLabel, kindLabel } from "@/lib/spaceDetails";
import { ChatDialog } from "@/components/ChatDialog";
import {
  ArrowLeft,
  MapPin,
  Phone,
  Navigation,
  Car,
  Bike,
  Truck,
  Shield,
  Zap,
  Clock,
  Building2,
  Store,
  Route,
  UtensilsCrossed,
  Loader2,
  MessageCircle,
  Lock,
  CalendarCheck,
  MoreHorizontal,
  IndianRupee,
  Star,
  Share2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";

interface ParkingSpace {
  admin_checked?: boolean | null;
  id: string;
  name: string;
  address: string;
  description: string | null;
  latitude: number;
  longitude: number;
  hourly_rate: number;
  bike_rate: number | null;
  car_rate: number | null;
  heavy_vehicle_rate: number | null;
  min_hourly_rate: number | null;
  max_hourly_rate: number | null;
  available_slots: number;
  total_slots: number;
  car_capacity: number;
  bike_capacity: number;
  heavy_vehicle_capacity: number | null;
  heavy_vehicle_available?: number | null;
  is_covered: boolean;
  has_cctv: boolean;
  has_ev_charging: boolean;
  images: string[];
  parking_type: string | null;
  owner_id: string;
  owner_phone?: string | null;
  space_kind?: string | null;
  max_car_size?: string | null;
  phone_visibility?: string | null;
  monthly_enabled?: boolean | null;
  car_available?: number | null;
  bike_available?: number | null;
  monthly_price?: number | null;
  monthly_car_price?: number | null;
  monthly_bike_price?: number | null;
  closed_from?: string | null;
  closed_until?: string | null;
  closed_for_vehicle?: string | null;
  is_available?: boolean | null;
  operating_hours_start: string | null;
  operating_hours_end: string | null;
  cities: {
    id: string;
    name: string;
    state: string;
  };
}

const mapContainerStyle = {
  width: "100%",
  height: "200px",
  borderRadius: "0.75rem",
};

const ParkingDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { ratings, loaded: ratingsLoaded } = useSpaceRatings(id ? [id] : [], !!user);
  const [space, setSpace] = useState<ParkingSpace | null>(null);
  const [ownerPhone, setOwnerPhone] = useState<string | null>(null);
  const ownerVerified = useVerifiedIds([space?.owner_id]).size > 0;
  const partner = useSpacePartners([space?.id], !!user)[space?.id ?? ""];
  const [loading, setLoading] = useState(true);
  const [bookingComplete, setBookingComplete] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const { settings } = useAppSettings();
  const hourlyOn = settings.hourlyEnabled;
  const [planChoice, setPlan] = useState<"hourly" | "monthly">(searchParams.get("plan") === "monthly" ? "monthly" : "hourly");
  // With hourly booking off, every booking is a monthly pass
  const plan = hourlyOn ? planChoice : "monthly";

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: apiKey || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  // Again after login or logout: a visitor can't read spaces, a logged-in person can
  useEffect(() => {
    if (id && !authLoading) fetchParkingSpace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, authLoading, user?.id]);

  const fetchParkingSpace = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("parking_spaces")
      .select(`id, owner_id, name, description, address, city_id, area_id, latitude, longitude, hourly_rate, total_slots, available_slots, amenities, images, status, is_covered, has_cctv, has_ev_charging, operating_hours_start, operating_hours_end, created_at, updated_at, parking_type, min_hourly_rate, max_hourly_rate, car_capacity, bike_capacity, parking_category, is_available, bike_rate, car_rate, heavy_vehicle_rate, heavy_vehicle_capacity, monthly_enabled, monthly_price, monthly_car_price, monthly_bike_price, car_available, bike_available, heavy_vehicle_available, closed_from, closed_until, closed_for_vehicle, admin_checked, space_kind, max_car_size, phone_visibility, cities (id, name, state)`)
      .eq("id", id)
      .maybeSingle();
    if (!error) setSpace(data ? (data as unknown as ParkingSpace) : null);
    setLoading(false);

    // Owner phone is restricted: only returned to the owner, an admin,
    // or a user with a confirmed booking for this space.
    if (data && id) {
      const { data: phone } = await supabase.rpc("get_owner_phone", {
        _parking_space_id: id,
      });
      setOwnerPhone((phone as string | null) ?? null);
    }
  };

  const handleCall = () => {
    if (ownerPhone) window.location.href = `tel:${ownerPhone}`;
  };

  const handleNavigate = () => {
    if (space) {
      window.location.assign(`https://www.google.com/maps/dir/?api=1&destination=${space.latitude},${space.longitude}`);
    }
  };

  const handleBookingComplete = () => {
    setBookingComplete(true);
    fetchParkingSpace();
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = space?.name || "Parking Space";
    if (navigator.share) {
      try { await navigator.share({ title, url }); } catch { /* sharing was cancelled */ }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        alert("Link copied to clipboard!");
      } catch {
        alert(url);
      }
    }
  };

  if (loading || authLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  // Visitors can't read spaces. Someone opening a shared link is asked to log in, then comes back here.
  if (!space && !user) {
    return (
      <MainLayout>
        <div className="container max-w-lg py-8 px-4">
          <div className="rounded-3xl border border-border bg-card p-8 text-center space-y-3">
            <Lock className="h-10 w-10 mx-auto text-muted-foreground/40" />
            <h2 className="text-lg font-semibold">Log in to see this parking space</h2>
            <p className="text-sm text-muted-foreground">
              The price, the location and the Space Provider are shown to people who are logged in.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button asChild className="h-11 rounded-xl"><Link to="/login" state={{ from: location }}>Log in</Link></Button>
              <Button asChild variant="outline" className="h-11 rounded-xl"><Link to="/signup" state={{ from: location }}>Sign up</Link></Button>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!space) {
    return (
      <MainLayout>
        <div className="container max-w-lg py-8 px-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          <div className="text-center py-16">
            <MapPin className="h-12 w-12 mx-auto mb-4 text-muted-foreground/40" />
            <h2 className="text-lg font-semibold mb-1">Not Found</h2>
            <p className="text-sm text-muted-foreground">This parking space may have been removed.</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  const availabilityPercent = Math.round((space.available_slots / space.total_slots) * 100);
  const isAvailable = space.available_slots > 0;
  const primaryRate = space.car_rate || space.hourly_rate;
  const monthlyCarPrice = Number(space.monthly_car_price) || 0;
  const monthlyBikePrice = Number(space.monthly_bike_price) || 0;
  const hasMonthly = !!space.monthly_enabled && (monthlyCarPrice > 0 || monthlyBikePrice > 0);
  const isCommercial = space.space_kind === "commercial";

  const takesCars = (space.car_capacity ?? 0) > 0 || (!((space.bike_capacity ?? 0) > 0) && !((space.heavy_vehicle_capacity ?? 0) > 0));
  // Answers the Space Provider gave. "Open to sky" is only said once they have answered.
  const aboutRows = [
    kindLabel(space.space_kind) && { label: "Kind of space", value: kindLabel(space.space_kind)! },
    (space.is_covered || space.space_kind) && { label: "Covered", value: space.is_covered ? "Covered" : "Open to sky" },
    takesCars && carSizeLabel(space.max_car_size) && { label: "Biggest car that fits", value: carSizeLabel(space.max_car_size)! },
  ].filter(Boolean) as { label: string; value: string }[];

  const amenities = [
    space.has_cctv && { icon: Shield, label: "CCTV Surveillance" },
    space.has_ev_charging && { icon: Zap, label: "EV Charging" },
  ].filter(Boolean) as { icon: typeof Shield; label: string }[];

  return (
    <MainLayout>
      <div className="container max-w-lg py-4 px-4 space-y-4">
        {/* Top bar */}
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
        </Button>

        {/* Image Gallery */}
        <ImageGallery images={space.images} name={space.name} carCapacity={space.car_capacity} bikeCapacity={space.bike_capacity}>
          <div className="absolute top-3 left-3 z-10">
            {hourlyOn ? <ParkingTypeBadge type={space.parking_type} /> : (
              <Badge className="bg-primary text-primary-foreground border-0 shadow-lg text-xs">Monthly pass</Badge>
            )}
          </div>
          <div className="absolute top-3 right-3 z-10 flex gap-2">
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-full shadow-lg bg-background/80 backdrop-blur-sm"
              onClick={(e) => { e.stopPropagation(); handleShare(); }}
            >
              <Share2 className="h-4 w-4" />
            </Button>
            <Badge className={`${isAvailable ? "bg-emerald-500" : "bg-destructive"} text-white border-0 shadow-lg`}>
              {isAvailable ? `${space.available_slots} Available` : "Full"}
            </Badge>
          </div>
        </ImageGallery>

        {/* Title & Location */}
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight">{tidyText(space.name)}</h1>
          {user && ratingsLoaded && <p><RatingLine rating={ratings[space.id] ?? null} className="text-sm" /></p>}
          {space.admin_checked && <p><CheckedBadge show /></p>}
          {ownerVerified && (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              <VerifiedTick show /> Verified Space Provider
            </p>
          )}
          <div className="flex items-start gap-1.5 text-muted-foreground">
            <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <p className="text-sm leading-snug">
              {tidyText(space.address)}
              {space.cities && <span className="text-muted-foreground/70"> · {space.cities.name}, {space.cities.state}</span>}
            </p>
          </div>
          {space.car_available != null && (
            <div className="flex flex-wrap gap-2 pt-1 text-xs font-semibold">
              {((space.car_capacity ?? 0) > 0 || (!((space.bike_capacity ?? 0) > 0) && !((space.heavy_vehicle_capacity ?? 0) > 0))) && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${space.car_available > 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
                  <Car className="h-3.5 w-3.5" /> Cars: {space.car_available > 0 ? `${space.car_available} free` : "Full"}
                </span>
              )}
              {(space.bike_capacity ?? 0) > 0 && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${(space.bike_available ?? 0) > 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
                  <Bike className="h-3.5 w-3.5" /> Bikes: {(space.bike_available ?? 0) > 0 ? `${space.bike_available} free` : "Full"}
                </span>
              )}
              {(space.heavy_vehicle_capacity ?? 0) > 0 && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${(space.heavy_vehicle_available ?? 0) > 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
                  <Truck className="h-3.5 w-3.5" /> Lorries: {(space.heavy_vehicle_available ?? 0) > 0 ? `${space.heavy_vehicle_available} free` : "Full"}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Quick Stats */}
        {user ? (!isCommercial ? (
          <div className="grid grid-cols-3 gap-3">
            {hourlyOn
              ? <StatCard icon={IndianRupee} label="Per hour" value={`₹${primaryRate}`} accent />
              : <StatCard icon={IndianRupee} label="30-day price" value={hasMonthly ? [monthlyCarPrice > 0 ? `Car ${formatRupees(monthlyCarPrice)}` : "", monthlyBikePrice > 0 ? `Bike ${formatRupees(monthlyBikePrice)}` : ""].filter(Boolean).join(" · ") : "Not set"} accent />}
            <StatCard
              icon={Car}
              label="Available"
              value={`${space.available_slots}/${space.total_slots}`}
              accent={isAvailable}
            />
            <StatCard
              icon={Clock}
              label="Hours"
              value={
                !space.operating_hours_start || !space.operating_hours_end ||
                (space.operating_hours_start.slice(0, 5) === "00:00" && space.operating_hours_end.slice(0, 5) === "23:59")
                  ? "24/7"
                  : `${space.operating_hours_start.slice(0, 5)}-${space.operating_hours_end.slice(0, 5)}`
              }
            />
          </div>
        ) : null) : (
          <LoginPromptCard
            icon={IndianRupee}
            title="Pricing & Availability"
            description="Login to view rates and slot availability"
          />
        )}

        {/* Vehicle Capacity */}
        {user && !isCommercial && (
          <Card className="border-border/60">
            <CardContent className="p-4">
              <h3 className="text-sm font-semibold mb-3">Parking Capacity</h3>
              <div className="flex gap-3">
                {(space.car_capacity > 0 || space.total_slots > 0) && (
                  <CapacityChip icon={Car} label="Cars" count={space.car_capacity || space.total_slots} />
                )}
                {space.bike_capacity > 0 && (
                  <CapacityChip icon={Bike} label="Bikes" count={space.bike_capacity} />
                )}
                {(space.heavy_vehicle_capacity ?? 0) > 0 && (
                  <CapacityChip icon={Truck} label="Lorries" count={space.heavy_vehicle_capacity ?? 0} />
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Amenities */}
        {!isCommercial && amenities.length > 0 && (
          <Card className="border-border/60">
            <CardContent className="p-4">
              <h3 className="text-sm font-semibold mb-3">Amenities</h3>
              <div className="flex flex-wrap gap-2">
                {amenities.map((a) => (
                  <Badge key={a.label} variant="secondary" className="py-1.5 px-3 gap-1.5 text-xs font-medium">
                    <a.icon className="h-3.5 w-3.5" />
                    {a.label}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* About the space: kind, covered, car size, and the Space Provider's note */}
        {!isCommercial && (aboutRows.length > 0 || space.description) && (
          <Card className="border-border/60">
            <CardContent className="p-4 space-y-3">
              <h3 className="text-sm font-semibold">About this space</h3>
              {aboutRows.length > 0 && (
                <dl className="space-y-1.5 text-sm">
                  {aboutRows.map((r) => (
                    <div key={r.label} className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{r.label}</dt>
                      <dd className="font-medium text-right">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {space.description && (
                <div>
                  <p className="text-xs text-muted-foreground">From the Space Provider</p>
                  <p className="text-sm leading-relaxed whitespace-pre-line">{space.description}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Contact Section */}
        {user ? (
          <Card className="border-border/60">
            <CardContent className="p-4 space-y-3">
              <h3 className="text-sm font-semibold">Space Provider</h3>
              <div>
                <p className="flex items-center gap-1.5 text-base font-semibold">
                  {partner?.name || "Space Provider"}
                  <VerifiedTick show={ownerVerified} />
                </p>
                {partner?.email_verified && <span className="mt-1 inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">Email verified ✓</span>}
                {ownerPhone ? (
                  <a href={`tel:${ownerPhone}`} className="mt-0.5 flex items-center gap-2 text-sm tabular-nums text-muted-foreground hover:text-primary">
                    <Phone className="h-4 w-4" />{formatPhone(ownerPhone)}
                  </a>
                ) : (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {space.phone_visibility === "all"
                      ? "No phone number on this listing."
                      : "The number shows here after the Space Provider accepts your request. You can chat now."}
                  </p>
                )}
              </div>
              {space.owner_id !== user.id && (
                <Button onClick={() => setChatOpen(true)} className="h-11 w-full">
                  <MessageCircle className="h-4 w-4 mr-1.5" /> Chat with the Space Provider
                </Button>
              )}
              <div className={`grid gap-2.5 ${ownerPhone ? "grid-cols-2" : "grid-cols-1"}`}>
                {ownerPhone && (
                  <Button variant="outline" onClick={handleCall} size="sm" className="h-10">
                    <Phone className="h-4 w-4 mr-1.5" /> Call
                  </Button>
                )}
                <Button variant="outline" onClick={handleNavigate} size="sm" className="h-10">
                  <Navigation className="h-4 w-4 mr-1.5" /> Directions
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <LoginPromptCard
            icon={Phone}
            title="Space Provider"
            description="Log in to see the Space Provider's name and number, and to book"
          />
        )}

        {/* Commercial listings and non-pass listings in monthly-only mode are contact-only. */}
        {!isCommercial && (hourlyOn || hasMonthly) && <>
        {/* Booking Section */}
        {user ? (
          bookingComplete ? (
            <Card className="border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20">
              <CardContent className="p-5 text-center space-y-2">
                <CalendarCheck className="h-10 w-10 mx-auto text-emerald-600" />
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">{plan === "monthly" ? "Monthly pass request sent" : "Booking request sent"}</p>
                <p className="text-sm text-muted-foreground">Waiting for the Space Provider to confirm. Your arrival code will appear in My Bookings.</p>
                <Button size="lg" onClick={() => navigate("/bookings")} className="mt-2 h-11 w-full rounded-xl">
                  Go to My Bookings
                </Button>
              </CardContent>
            </Card>
          ) : space.is_available === false ? (
            <Card className="border-amber-500/50 bg-amber-50 dark:bg-amber-950/20">
              <CardContent className="p-5 text-center space-y-1">
                <p className="text-lg font-semibold">Not taking bookings right now</p>
                <p className="text-sm text-muted-foreground">The Space Provider has paused new bookings. Please check again later.</p>
              </CardContent>
            </Card>
          ) : closureState(space) === "closed" && !space.closed_for_vehicle ? (
            <Card className="border-amber-500/50 bg-amber-50 dark:bg-amber-950/20">
              <CardContent className="p-5 text-center space-y-1">
                <p className="text-lg font-semibold">This space is closed for now</p>
                <p className="text-sm text-muted-foreground">
                  {space.closed_until
                    ? `It opens again on ${formatDate(new Date(space.closed_until), "d MMM")}.`
                    : "The Space Provider will open it again later."}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
            {closureState(space) !== "open" && (
              <p className="rounded-xl border border-amber-500/50 bg-amber-50 px-4 py-3 text-sm dark:bg-amber-950/20">
                {closureState(space) === "closed"
                  ? `This space is kept for one vehicle${space.closed_until ? ` until ${formatDate(new Date(space.closed_until), "d MMM")}` : ""}. Only that vehicle number can book it.`
                  : `This space is closed from ${formatDate(new Date(space.closed_from!), "d MMM")}${space.closed_until ? ` and opens again on ${formatDate(new Date(space.closed_until), "d MMM")}` : ""}. You can't book it for those days.`}
              </p>
            )}
            {hourlyOn && hasMonthly && (
              <div role="tablist" aria-label="Booking type" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                {(["hourly", "monthly"] as const).map((p) => (
                  <button
                    key={p}
                    role="tab"
                    aria-selected={plan === p}
                    onClick={() => setPlan(p)}
                    className={`rounded-lg py-2.5 text-sm font-semibold transition-colors ${plan === p ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
                  >
                    {p === "hourly" ? "Hourly" : "Monthly · Car / Bike prices"}
                  </button>
                ))}
              </div>
            )}
            {!hourlyOn && !hasMonthly ? (
              <Card className="border-border/60">
                <CardContent className="p-5 text-center space-y-1">
                  <p className="text-lg font-semibold">No monthly pass here yet</p>
                  <p className="text-sm text-muted-foreground">
                    The Space Provider hasn't set a price for 30 days. Please pick another space.
                  </p>
                </CardContent>
              </Card>
            ) : plan === "monthly" && hasMonthly ? (
              <MonthlyBookingForm
                parkingSpaceId={space.id}
                monthlyCarPrice={monthlyCarPrice}
                monthlyBikePrice={monthlyBikePrice}
                availableSlots={space.available_slots}
                carAvailable={space.car_available}
                bikeAvailable={space.bike_available}
                bikeCapacity={space.bike_capacity}
                maxCarSize={space.max_car_size}
                onBookingComplete={handleBookingComplete}
              />
            ) : (
            <BookingForm
              parkingSpaceId={space.id}
              hourlyRate={space.hourly_rate}
              carRate={space.car_rate}
              bikeRate={space.bike_rate}
              carCapacity={space.heavy_vehicle_capacity ? space.car_capacity : (space.car_capacity || space.total_slots)}
              bikeCapacity={space.bike_capacity}
              availableSlots={space.available_slots}
              carAvailable={space.car_available}
              bikeAvailable={space.bike_available}
              heavyVehicleRate={space.heavy_vehicle_rate}
              heavyVehicleCapacity={space.heavy_vehicle_capacity}
              heavyVehicleAvailable={space.heavy_vehicle_available}
              userId={user.id}
              onBookingComplete={handleBookingComplete}
            />
            )}
            </div>
          )
        ) : (
          <LoginPromptCard
            icon={CalendarCheck}
            title={hourlyOn ? "Book This Space" : "Get a monthly pass"}
            description={hourlyOn ? "Login to reserve a parking spot" : "Log in to ask for a monthly pass at this space"}
          />
        )}

        </>}

        {/* Map */}
        <Card className="border-border/60 overflow-hidden">
          <CardContent className="p-4 space-y-3">
            <h3 className="text-sm font-semibold">Location</h3>
            {user ? (
              isLoaded && space.latitude && space.longitude &&
              (space.latitude !== 0 || space.longitude !== 0) ? (
                <GoogleMap
                  mapContainerStyle={mapContainerStyle}
                  center={{ lat: space.latitude, lng: space.longitude }}
                  zoom={16}
                  options={{ streetViewControl: false, mapTypeControl: false, fullscreenControl: false }}
                >
                  <Marker position={{ lat: space.latitude, lng: space.longitude }} />
                </GoogleMap>
              ) : (
                <div className="h-[200px] bg-muted rounded-xl flex flex-col items-center justify-center">
                  <MapPin className="h-8 w-8 mb-2 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">Location not available</p>
                </div>
              )
            ) : (
              <div className="h-[200px] bg-muted/50 rounded-xl flex flex-col items-center justify-center border border-dashed border-border">
                <Lock className="h-6 w-6 mb-2 text-muted-foreground/50" />
                <p className="text-sm font-medium mb-0.5">Exact Location</p>
                <p className="text-xs text-muted-foreground mb-3">Login to view on map</p>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/login">Login</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bottom spacer for mobile */}
        <div className="h-4" />
      </div>

      {user && space.owner_id !== user.id && (
        <ChatDialog
          open={chatOpen}
          onOpenChange={setChatOpen}
          receiverId={space.owner_id}
          receiverName={partner?.name || "Space Provider"}
          parkingSpaceId={space.id}
          parkingSpaceName={tidyText(space.name)}
        />
      )}

    </MainLayout>
  );
};

/* ─── Sub-components ─── */

const ImageGallery = ({ images, name, carCapacity, bikeCapacity, children }: { images: string[]; name: string; carCapacity: number; bikeCapacity: number; children: React.ReactNode }) => {
  const [idx, setIdx] = useState(0);
  const hasMultiple = images?.length > 1;

  return (
    <div className="relative rounded-xl overflow-hidden bg-muted aspect-[16/9]">
      <img src={images?.length > 0 ? images[idx] : defaultParkingImage(carCapacity, bikeCapacity)} alt={`${name} parking space`} className="h-full w-full object-cover transition-opacity duration-300" decoding="async" />
      {children}
      {hasMultiple && (
        <>
          <Button
            size="icon"
            variant="secondary"
            className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-background/80 backdrop-blur-sm shadow z-10"
            onClick={() => setIdx((i) => (i - 1 + images.length) % images.length)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="secondary"
            className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-background/80 backdrop-blur-sm shadow z-10"
            onClick={() => setIdx((i) => (i + 1) % images.length)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
            {images.map((_, i) => (
              <button
                key={i}
                onClick={() => setIdx(i)}
                className={`h-1.5 rounded-full transition-all ${i === idx ? "w-4 bg-white" : "w-1.5 bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const ParkingTypeBadge = ({ type }: { type: string | null }) => {
  const config: Record<string, { label: string; icon?: typeof Car; className: string }> = {
    free: { label: "Free", className: "bg-emerald-500 text-white" },
    government: { label: "Government", className: "bg-blue-600 text-white" },
    mall: { label: "Mall", icon: Building2, className: "bg-purple-600 text-white" },
    hotel: { label: "Hotel", icon: Store, className: "bg-amber-600 text-white" },
    highway: { label: "Highway", icon: Route, className: "bg-orange-600 text-white" },
    restaurant: { label: "Restaurant", icon: UtensilsCrossed, className: "bg-pink-600 text-white" },
    others: { label: "Others", icon: MoreHorizontal, className: "bg-secondary text-secondary-foreground" },
  };
  const c = config[type || ""] || { label: "Paid", className: "bg-primary text-primary-foreground" };
  const Icon = c.icon;
  return (
    <Badge className={`${c.className} border-0 shadow-lg text-xs`}>
      {Icon && <Icon className="h-3 w-3 mr-1" />}
      {c.label}
    </Badge>
  );
};

const StatCard = ({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: typeof Car;
  label: string;
  value: string;
  accent?: boolean;
}) => (
  <Card className="border-border/60">
    <CardContent className="p-3 text-center space-y-1">
      <Icon className={`h-4 w-4 mx-auto ${accent ? "text-primary" : "text-muted-foreground"}`} />
      <p className={`text-base font-bold ${accent ? "text-primary" : ""}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </CardContent>
  </Card>
);

const CapacityChip = ({ icon: Icon, label, count }: { icon: typeof Car; label: string; count: number }) => (
  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/60 text-sm">
    <Icon className="h-4 w-4 text-primary" />
    <span className="font-medium">{count}</span>
    <span className="text-muted-foreground text-xs">{label}</span>
  </div>
);

const LoginPromptCard = ({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Lock;
  title: string;
  description: string;
}) => (
  <Card className="border-dashed border-border/60">
    <CardContent className="p-5 text-center space-y-2">
      <Icon className="h-7 w-7 mx-auto text-muted-foreground/40" />
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs text-muted-foreground">{description}</p>
      <Button size="sm" asChild className="mt-1">
        <Link to="/login">Login to View</Link>
      </Button>
    </CardContent>
  </Card>
);

export default ParkingDetail;
