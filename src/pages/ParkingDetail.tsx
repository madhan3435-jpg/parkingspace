import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { ChatDialog } from "@/components/ChatDialog";
import { BookingForm } from "@/components/BookingForm";
import { toast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  MapPin,
  Phone,
  MessageCircle,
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
  Lock,
  CalendarCheck,
  MoreHorizontal,
} from "lucide-react";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";

interface ParkingSpace {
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
  is_covered: boolean;
  has_cctv: boolean;
  has_ev_charging: boolean;
  images: string[];
  parking_type: string | null;
  owner_id: string;
  owner_phone: string | null;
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
  height: "250px",
  borderRadius: "0.5rem",
};

const ParkingDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [space, setSpace] = useState<ParkingSpace | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [bookingComplete, setBookingComplete] = useState(false);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: apiKey || "",
    libraries: ["places"],
  });

  useEffect(() => {
    if (id) {
      fetchParkingSpace();
    }
  }, [id]);

  const fetchParkingSpace = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("parking_spaces")
      .select(`
        *,
        cities (id, name, state)
      `)
      .eq("id", id)
      .maybeSingle();

    if (!error && data) {
      setSpace(data as ParkingSpace);
    }
    setLoading(false);
  };

  const handleCall = () => {
    if (space?.owner_phone) {
      window.location.href = `tel:${space.owner_phone}`;
    }
  };

  const handleChat = () => {
    if (!user) {
      navigate("/login");
      return;
    }
    setChatOpen(true);
  };

  const handleNavigate = () => {
    if (space) {
      const url = `https://www.google.com/maps/dir/?api=1&destination=${space.latitude},${space.longitude}`;
      window.open(url, "_blank");
    }
  };

  const getParkingTypeBadge = (type: string | null) => {
    switch (type) {
      case "free":
        return <Badge className="bg-success text-success-foreground">Free Parking</Badge>;
      case "government":
        return <Badge variant="secondary">Government</Badge>;
      case "mall":
        return <Badge className="bg-accent text-accent-foreground"><Building2 className="h-3 w-3 mr-1" />Mall</Badge>;
      case "hotel":
        return <Badge className="bg-blue-500 text-white"><Store className="h-3 w-3 mr-1" />Hotel</Badge>;
      case "highway":
        return <Badge className="bg-orange-500 text-white"><Route className="h-3 w-3 mr-1" />Highway</Badge>;
      case "restaurant":
        return <Badge className="bg-pink-500 text-white"><UtensilsCrossed className="h-3 w-3 mr-1" />Restaurant</Badge>;
      case "others":
        return <Badge variant="outline"><MoreHorizontal className="h-3 w-3 mr-1" />Others</Badge>;
      default:
        return <Badge variant="outline">Paid Parking</Badge>;
    }
  };

  const handleBookingComplete = () => {
    setBookingComplete(true);
    // Optionally refetch the parking space to update availability
    fetchParkingSpace();
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="container max-w-2xl py-8">
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!space) {
    return (
      <MainLayout>
        <div className="container max-w-2xl py-8">
          <Button variant="ghost" onClick={() => navigate(-1)} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <div className="text-center py-20">
            <MapPin className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
            <h2 className="text-xl font-semibold mb-2">Parking Space Not Found</h2>
            <p className="text-muted-foreground">This parking space may have been removed or is no longer available.</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container max-w-2xl py-6">
        {/* Back Button */}
        <Button variant="ghost" onClick={() => navigate(-1)} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Search
        </Button>

        {/* Main Card */}
        <Card>
          <CardContent className="p-0">
            {/* Image or Placeholder */}
            <div className="h-48 bg-muted flex items-center justify-center rounded-t-lg">
              {space.images && space.images.length > 0 ? (
                <img
                  src={space.images[0]}
                  alt={space.name}
                  className="h-full w-full object-cover rounded-t-lg"
                />
              ) : (
                <Car className="h-16 w-16 text-muted-foreground" />
              )}
            </div>

            <div className="p-6 space-y-6">
              {/* Header */}
              <div>
                <div className="flex items-start justify-between gap-4 mb-2">
                  <h1 className="text-2xl font-bold">{space.name}</h1>
                  {getParkingTypeBadge(space.parking_type)}
                </div>
                
                {/* Address */}
                <div className="flex items-start gap-2 text-muted-foreground">
                  <MapPin className="h-5 w-5 mt-0.5 flex-shrink-0" />
                  <p>{space.address}</p>
                </div>
                
                {space.cities && (
                  <p className="text-sm text-muted-foreground ml-7">
                    {space.cities.name}, {space.cities.state}
                  </p>
                )}
              </div>

              {/* Contact Section */}
              {user ? (
                <div className="p-4 bg-muted/50 rounded-lg space-y-3">
                  <h3 className="font-semibold">Contact Owner</h3>
                  
                  {space.owner_phone ? (
                    <div className="flex items-center gap-3">
                      <Phone className="h-5 w-5 text-primary" />
                      <span className="font-medium">{space.owner_phone}</span>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Phone number not available. Use chat to contact the owner.
                    </p>
                  )}

                  <div className="flex gap-3">
                    {space.owner_phone ? (
                      <Button onClick={handleCall} className="flex-1">
                        <Phone className="h-4 w-4 mr-2" />
                        Call Now
                      </Button>
                    ) : (
                      <Button onClick={handleChat} className="flex-1">
                        <MessageCircle className="h-4 w-4 mr-2" />
                        Chat with Owner
                      </Button>
                    )}
                    <Button variant="outline" onClick={handleNavigate} className="flex-1">
                      <Navigation className="h-4 w-4 mr-2" />
                      Get Directions
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-muted/50 rounded-lg text-center">
                  <Lock className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                  <p className="font-medium mb-1">Contact Owner</p>
                  <p className="text-sm text-muted-foreground mb-3">
                    Login to contact the parking owner and get directions
                  </p>
                  <Button asChild>
                    <Link to="/login">Login to View</Link>
                  </Button>
                </div>
              )}

              {/* Availability & Pricing */}
              {user ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 border rounded-lg text-center">
                      <p className="text-sm text-muted-foreground mb-1">Availability</p>
                      <p className="text-2xl font-bold text-primary">
                        {space.available_slots}/{space.total_slots}
                      </p>
                      <p className="text-xs text-muted-foreground">slots available</p>
                    </div>
                    <div className="p-4 border rounded-lg text-center">
                      <p className="text-sm text-muted-foreground mb-1">Base Rate</p>
                      <p className="text-2xl font-bold text-primary">₹{space.hourly_rate}</p>
                      <p className="text-xs text-muted-foreground">per hour</p>
                    </div>
                  </div>
                  
                  {/* Vehicle-specific rates */}
                  <div className="grid grid-cols-3 gap-3">
                    {(space.bike_rate || space.bike_capacity > 0) && (
                      <div className="p-3 border rounded-lg text-center bg-muted/30">
                        <Bike className="h-5 w-5 mx-auto mb-1 text-primary" />
                        <p className="text-lg font-bold">₹{space.bike_rate || space.hourly_rate}</p>
                        <p className="text-xs text-muted-foreground">Bike/hr</p>
                      </div>
                    )}
                    {(space.car_rate || space.car_capacity > 0) && (
                      <div className="p-3 border rounded-lg text-center bg-muted/30">
                        <Car className="h-5 w-5 mx-auto mb-1 text-primary" />
                        <p className="text-lg font-bold">₹{space.car_rate || space.hourly_rate}</p>
                        <p className="text-xs text-muted-foreground">Car/hr</p>
                      </div>
                    )}
                    {(space.heavy_vehicle_rate || (space.heavy_vehicle_capacity && space.heavy_vehicle_capacity > 0)) && (
                      <div className="p-3 border rounded-lg text-center bg-muted/30">
                        <Truck className="h-5 w-5 mx-auto mb-1 text-primary" />
                        <p className="text-lg font-bold">₹{space.heavy_vehicle_rate || space.hourly_rate}</p>
                        <p className="text-xs text-muted-foreground">Heavy/hr</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 border rounded-lg text-center bg-muted/30">
                  <Lock className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                  <p className="font-medium mb-1">Pricing & Availability</p>
                  <p className="text-sm text-muted-foreground mb-3">
                    Login to view rates and slot availability
                  </p>
                  <Button size="sm" asChild>
                    <Link to="/login">Login</Link>
                  </Button>
                </div>
              )}

              {/* Booking Section */}
              {user ? (
                bookingComplete ? (
                  <div className="p-4 border rounded-lg bg-success/10 text-center">
                    <CalendarCheck className="h-8 w-8 mx-auto mb-2 text-success" />
                    <p className="font-semibold text-success">Booking Request Sent!</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      The owner will confirm your booking shortly.
                    </p>
                    <Button 
                      variant="outline" 
                      className="mt-3"
                      onClick={() => setBookingComplete(false)}
                    >
                      Book Again
                    </Button>
                  </div>
                ) : (
                  <BookingForm
                    parkingSpaceId={space.id}
                    hourlyRate={space.hourly_rate}
                    bikeRate={space.bike_rate}
                    carRate={space.car_rate}
                    heavyVehicleRate={space.heavy_vehicle_rate}
                    minRate={space.min_hourly_rate}
                    maxRate={space.max_hourly_rate}
                    carCapacity={space.car_capacity || space.total_slots}
                    bikeCapacity={space.bike_capacity || 0}
                    heavyVehicleCapacity={space.heavy_vehicle_capacity || 0}
                    availableSlots={space.available_slots}
                    userId={user.id}
                    onBookingComplete={handleBookingComplete}
                  />
                )
              ) : (
                <div className="p-4 border rounded-lg text-center bg-muted/30">
                  <CalendarCheck className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                  <p className="font-medium mb-1">Book This Space</p>
                  <p className="text-sm text-muted-foreground mb-3">
                    Login to book this parking space
                  </p>
                  <Button size="sm" asChild>
                    <Link to="/login">Login to Book</Link>
                  </Button>
                </div>
              )}

              {/* Vehicle Capacity */}
              <div>
                <h3 className="font-semibold mb-3">Vehicle Capacity</h3>
                <div className="flex flex-wrap gap-4">
                  {space.bike_capacity > 0 && (
                    <div className="flex items-center gap-2 p-3 border rounded-lg">
                      <Bike className="h-5 w-5 text-primary" />
                      <span>{space.bike_capacity} Bikes</span>
                    </div>
                  )}
                  {(space.car_capacity > 0 || space.total_slots > 0) && (
                    <div className="flex items-center gap-2 p-3 border rounded-lg">
                      <Car className="h-5 w-5 text-primary" />
                      <span>{space.car_capacity || space.total_slots} Cars</span>
                    </div>
                  )}
                  {space.heavy_vehicle_capacity && space.heavy_vehicle_capacity > 0 && (
                    <div className="flex items-center gap-2 p-3 border rounded-lg">
                      <Truck className="h-5 w-5 text-primary" />
                      <span>{space.heavy_vehicle_capacity} Heavy Vehicles</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Operating Hours */}
              {space.operating_hours_start && space.operating_hours_end && (
                user ? (
                  <div>
                    <h3 className="font-semibold mb-3">Operating Hours</h3>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Clock className="h-5 w-5" />
                      <span>
                        {space.operating_hours_start} - {space.operating_hours_end}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 border rounded-lg text-center bg-muted/30">
                    <div className="flex items-center justify-center gap-2 text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span className="text-sm">Operating hours available after login</span>
                    </div>
                  </div>
                )
              )}

              {/* Amenities */}
              {(space.is_covered || space.has_cctv || space.has_ev_charging) && (
                <div>
                  <h3 className="font-semibold mb-3">Amenities</h3>
                  <div className="flex flex-wrap gap-2">
                    {space.is_covered && (
                      <Badge variant="secondary" className="py-2 px-3">
                        Covered Parking
                      </Badge>
                    )}
                    {space.has_cctv && (
                      <Badge variant="secondary" className="py-2 px-3">
                        <Shield className="h-4 w-4 mr-1" />
                        CCTV Surveillance
                      </Badge>
                    )}
                    {space.has_ev_charging && (
                      <Badge variant="secondary" className="py-2 px-3">
                        <Zap className="h-4 w-4 mr-1" />
                        EV Charging
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Description */}
              {space.description && (
                <div>
                  <h3 className="font-semibold mb-2">About this space</h3>
                  <p className="text-muted-foreground">{space.description}</p>
                </div>
              )}

              {/* Map */}
              <div>
                <h3 className="font-semibold mb-3">Location</h3>
                {user ? (
                  isLoaded && space.latitude !== null && space.longitude !== null && 
                  (space.latitude !== 0 || space.longitude !== 0) ? (
                    <GoogleMap
                      mapContainerStyle={mapContainerStyle}
                      center={{ lat: space.latitude, lng: space.longitude }}
                      zoom={16}
                      options={{
                        streetViewControl: false,
                        mapTypeControl: false,
                        fullscreenControl: false,
                      }}
                    >
                      <Marker position={{ lat: space.latitude, lng: space.longitude }} />
                    </GoogleMap>
                  ) : (
                    <div className="h-[250px] bg-muted rounded-lg flex flex-col items-center justify-center">
                      <MapPin className="h-8 w-8 mb-2 text-muted-foreground" />
                      <p className="text-muted-foreground font-medium">Location not available</p>
                      <p className="text-sm text-muted-foreground mt-1">Contact owner for exact address</p>
                    </div>
                  )
                ) : (
                  <div className="h-[250px] bg-muted/50 rounded-lg flex flex-col items-center justify-center border">
                    <Lock className="h-8 w-8 mb-2 text-muted-foreground" />
                    <p className="font-medium mb-1">Exact Location</p>
                    <p className="text-sm text-muted-foreground mb-3">Login to see the exact location on map</p>
                    <Button size="sm" asChild>
                      <Link to="/login">Login to View</Link>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chat Dialog */}
      {space && (
        <ChatDialog
          open={chatOpen}
          onOpenChange={setChatOpen}
          receiverId={space.owner_id}
          receiverName="Owner"
          parkingSpaceId={space.id}
          parkingSpaceName={space.name}
        />
      )}
    </MainLayout>
  );
};

export default ParkingDetail;
