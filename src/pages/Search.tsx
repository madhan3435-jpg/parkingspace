import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { 
  Search as SearchIcon, 
  MapPin, 
  Clock, 
  Star,
  Car,
  Bike,
  Shield,
  Zap,
  ChevronRight,
  Navigation,
  Building2,
  Store,
  Route,
  UtensilsCrossed,
  Phone,
  MessageCircle,
  MoreHorizontal
} from "lucide-react";
import { Link } from "react-router-dom";
import SearchFilters, { ActiveFilters, FilterState } from "@/components/SearchFilters";
import MapView from "@/components/MapView";
import { ChatDialog } from "@/components/ChatDialog";

interface City {
  id: string;
  name: string;
  state: string;
}

interface ParkingSpace {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  hourly_rate: number;
  min_hourly_rate: number | null;
  max_hourly_rate: number | null;
  available_slots: number;
  total_slots: number;
  car_capacity: number;
  bike_capacity: number;
  is_covered: boolean;
  has_cctv: boolean;
  has_ev_charging: boolean;
  images: string[];
  parking_type: string | null;
  parking_category: string | null;
  owner_id: string;
  owner_phone: string | null;
  is_available: boolean;
  cities: City;
  distance?: number;
}

const defaultFilters: FilterState = {
  parkingTypes: [],
  amenities: [],
  priceRange: [0, 500],
  onlyAvailable: false,
};

const Search = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const cityParam = searchParams.get("city");
  
  const [searchQuery, setSearchQuery] = useState("");
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [useNearby, setUseNearby] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [chatDialog, setChatDialog] = useState<{
    open: boolean;
    receiverId: string;
    receiverName: string;
    parkingSpaceId: string;
    parkingSpaceName: string;
  } | null>(null);

  useEffect(() => {
    fetchCities();
  }, []);

  // Default to Hyderabad or use URL param
  useEffect(() => {
    if (cities.length > 0) {
      if (cityParam) {
        const matchingCity = cities.find(
          (c) => c.name.toLowerCase() === cityParam.toLowerCase()
        );
        if (matchingCity) {
          setSelectedCity(matchingCity.id);
          return;
        }
      }
      // Default to Hyderabad
      const hyderabad = cities.find(
        (c) => c.name.toLowerCase() === "hyderabad"
      );
      if (hyderabad && !selectedCity) {
        setSelectedCity(hyderabad.id);
      }
    }
  }, [cityParam, cities]);

  useEffect(() => {
    fetchParkingSpaces();
  }, [selectedCity, filters, useNearby, userLocation]);

  const handleNearbyClick = () => {
    if (useNearby) {
      // Turn off nearby mode
      setUseNearby(false);
      setUserLocation(null);
      return;
    }

    setLocationLoading(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          setUseNearby(true);
          setSelectedCity(null); // Clear city selection when using nearby
          setLocationLoading(false);
        },
        (error) => {
          console.error("Error getting location:", error);
          setLocationLoading(false);
          alert("Unable to get your location. Please enable location access.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setLocationLoading(false);
      alert("Geolocation is not supported by your browser.");
    }
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Radius of the earth in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in km
  };

  const fetchCities = async () => {
    const { data, error } = await supabase
      .from("cities")
      .select("*")
      .eq("is_active", true)
      .order("name");

    if (!error && data) {
      setCities(data);
    }
  };

  const fetchParkingSpaces = async () => {
    setLoading(true);
    let query = supabase
      .from("parking_spaces")
      .select(`
        *,
        cities (id, name, state)
      `)
      .eq("status", "approved")
      .eq("is_available", true);

    if (selectedCity) {
      query = query.eq("city_id", selectedCity);
    }

    if (searchQuery) {
      query = query.or(`name.ilike.%${searchQuery}%,address.ilike.%${searchQuery}%`);
    }

    // Apply parking type filters
    if (filters.parkingTypes.length > 0) {
      query = query.in("parking_type", filters.parkingTypes as ("paid" | "free" | "government" | "mall")[]);
    }

    // Apply price range filter
    query = query.gte("hourly_rate", filters.priceRange[0]);
    query = query.lte("hourly_rate", filters.priceRange[1]);

    // Apply availability filter
    if (filters.onlyAvailable) {
      query = query.gt("available_slots", 0);
    }

    // Apply amenity filters
    if (filters.amenities.includes("covered")) {
      query = query.eq("is_covered", true);
    }
    if (filters.amenities.includes("cctv")) {
      query = query.eq("has_cctv", true);
    }
    if (filters.amenities.includes("ev_charging")) {
      query = query.eq("has_ev_charging", true);
    }

    const { data, error } = await query.order("available_slots", { ascending: false });

    if (!error && data) {
      let spaces = data as ParkingSpace[];
      
      // If using nearby, sort by distance and filter within 10km
      if (useNearby && userLocation) {
        spaces = spaces
          .map((space) => ({
            ...space,
            distance: calculateDistance(
              userLocation.lat,
              userLocation.lng,
              space.latitude,
              space.longitude
            ),
          }))
          .filter((space) => space.latitude !== 0 && space.longitude !== 0) // Filter out spaces without valid coordinates
          .sort((a, b) => (a.distance || 0) - (b.distance || 0));
      }
      
      setParkingSpaces(spaces);
    }
    setLoading(false);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchParkingSpaces();
  };

  const handleRemoveFilter = (type: string, value?: string) => {
    const newFilters = { ...filters };
    
    switch (type) {
      case "parkingType":
        newFilters.parkingTypes = newFilters.parkingTypes.filter((t) => t !== value);
        break;
      case "amenity":
        newFilters.amenities = newFilters.amenities.filter((a) => a !== value);
        break;
      case "available":
        newFilters.onlyAvailable = false;
        break;
      case "price":
        newFilters.priceRange = [0, 500];
        break;
    }
    
    setFilters(newFilters);
  };

  const getParkingTypeBadge = (type: string | null) => {
    switch (type) {
      case "free":
        return <Badge className="bg-success text-success-foreground">Free</Badge>;
      case "government":
        return <Badge variant="secondary">Govt</Badge>;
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
        return <Badge variant="outline">Paid</Badge>;
    }
  };

  const openGoogleMapsNavigation = (lat: number, lng: number, name: string) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=${encodeURIComponent(name)}`;
    window.open(url, "_blank");
  };

  const handleCallOwner = (phone: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      window.location.href = "/login";
      return;
    }
    // Validate phone before initiating call
    if (phone && /^(\+91)?[6-9]\d{9}$/.test(phone.replace(/\s/g, ""))) {
      window.location.href = `tel:${encodeURIComponent(phone)}`;
    }
  };

  const handleChatOwner = (space: ParkingSpace, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      window.location.href = "/login";
      return;
    }
    setChatDialog({
      open: true,
      receiverId: space.owner_id,
      receiverName: "Owner",
      parkingSpaceId: space.id,
      parkingSpaceName: space.name,
    });
  };

  return (
    <MainLayout hideFooter>
      <div className="flex flex-col h-[calc(100vh-4rem)]">
        {/* Search Header */}
        <div className="bg-card border-b p-4">
          <form onSubmit={handleSearch} className="container">
            <div className="flex flex-col sm:flex-row gap-3">
              {/* Nearby Button */}
              <Button
                type="button"
                variant={useNearby ? "default" : "outline"}
                onClick={handleNearbyClick}
                disabled={locationLoading}
                className="flex-shrink-0"
              >
                {locationLoading ? (
                  <div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                ) : (
                  <Navigation className="h-4 w-4 mr-2" />
                )}
                Nearby
              </Button>

              {/* City Selector */}
              <select
                value={useNearby ? "" : (selectedCity || "")}
                onChange={(e) => {
                  setUseNearby(false);
                  setUserLocation(null);
                  setSelectedCity(e.target.value || null);
                }}
                className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                disabled={useNearby}
              >
                <option value="">All Cities</option>
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>

              {/* Search Input */}
              <div className="relative flex-1">
                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by location, landmark, or area..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              <Button type="submit" disabled={loading}>
                <SearchIcon className="mr-2 h-4 w-4" />
                Search
              </Button>

              <SearchFilters
                filters={filters}
                onFiltersChange={setFilters}
                onClearFilters={() => setFilters(defaultFilters)}
              />
            </div>
            
            {/* Active Filters */}
            <ActiveFilters filters={filters} onRemoveFilter={handleRemoveFilter} />
          </form>
        </div>

        {/* Main Content */}
        <div className="flex-1 grid lg:grid-cols-2">
          {/* Results List */}
          <div className="overflow-y-auto p-4 border-r">
            <div className="space-y-4">
              {loading ? (
                <div className="text-center py-12">
                  <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                  <p className="text-muted-foreground">Searching parking spots...</p>
                </div>
              ) : parkingSpaces.length === 0 ? (
                <div className="text-center py-12">
                  <MapPin className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <h3 className="font-semibold mb-2">No Parking Spots Found</h3>
                  <p className="text-muted-foreground text-sm mb-4">
                    {selectedCity
                      ? "Try searching a different area or adjusting filters"
                      : "Select a city to see available parking spots"}
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground mb-4">
                    Found {parkingSpaces.length} parking spot{parkingSpaces.length !== 1 ? "s" : ""}
                  </p>
                  {parkingSpaces.map((space) => (
                    <div
                      key={space.id}
                      onMouseEnter={() => setSelectedSpaceId(space.id)}
                      onMouseLeave={() => setSelectedSpaceId(null)}
                    >
                      <Link to={`/parking/${space.id}`}>
                        <Card className={`hover:shadow-card transition-shadow cursor-pointer group ${
                          selectedSpaceId === space.id ? "ring-2 ring-primary" : ""
                        }`}>
                          <CardContent className="p-4">
                            <div className="flex gap-4">
                              {/* Thumbnail */}
                              <div className="h-24 w-24 bg-muted rounded-lg flex items-center justify-center flex-shrink-0">
                                {space.images && space.images.length > 0 ? (
                                  <img
                                    src={space.images[0]}
                                    alt={space.name}
                                    className="h-full w-full object-cover rounded-lg"
                                  />
                                ) : (
                                  <Car className="h-8 w-8 text-muted-foreground" />
                                )}
                              </div>

                              {/* Details */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <h3 className="font-semibold truncate group-hover:text-primary transition-colors">
                                      {space.name}
                                    </h3>
                                    {getParkingTypeBadge(space.parking_type)}
                                  </div>
                                  <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                                </div>
                                <p className="text-sm text-muted-foreground truncate mb-2">
                                  <MapPin className="inline h-3 w-3 mr-1" />
                                  {space.address}
                                </p>

                                {/* Vehicle Capacity */}
                                <div className="flex gap-3 mb-2">
                                  {(space.car_capacity > 0 || space.total_slots > 0) && (
                                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                                      <Car className="h-3 w-3" />
                                      {space.car_capacity || space.total_slots} cars
                                    </span>
                                  )}
                                  {space.bike_capacity > 0 && (
                                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                                      <Bike className="h-3 w-3" />
                                      {space.bike_capacity} bikes
                                    </span>
                                  )}
                                </div>

                                {/* Amenities */}
                                <div className="flex gap-2 mb-2 flex-wrap">
                                  {space.is_covered && (
                                    <Badge variant="secondary" className="text-xs">Covered</Badge>
                                  )}
                                  {space.has_cctv && (
                                    <Badge variant="secondary" className="text-xs">
                                      <Shield className="h-3 w-3 mr-1" />
                                      CCTV
                                    </Badge>
                                  )}
                                  {space.has_ev_charging && (
                                    <Badge variant="secondary" className="text-xs">
                                      <Zap className="h-3 w-3 mr-1" />
                                      EV
                                    </Badge>
                                  )}
                                </div>

                                {/* Price & Availability */}
                                <div className="flex items-center justify-between">
                                  {user ? (
                                    <>
                                      <div className="flex items-center gap-2">
                                        <span className={`inline-flex h-2 w-2 rounded-full ${
                                          space.available_slots > 0 ? "bg-success" : "bg-destructive"
                                        }`} />
                                        <span className="text-sm">
                                          {space.available_slots}/{space.total_slots} available
                                        </span>
                                      </div>
                                      <div className="text-right">
                                        {space.min_hourly_rate && space.max_hourly_rate ? (
                                          <>
                                            <span className="font-bold text-primary">₹{space.min_hourly_rate}-{space.max_hourly_rate}</span>
                                            <span className="text-sm text-muted-foreground">/hr</span>
                                          </>
                                        ) : (
                                          <>
                                            <span className="font-bold text-primary">₹{space.hourly_rate}</span>
                                            <span className="text-sm text-muted-foreground">/hr</span>
                                          </>
                                        )}
                                      </div>
                                    </>
                                  ) : (
                                    <div className="w-full text-center">
                                      <Link 
                                        to="/login" 
                                        className="text-sm text-primary hover:underline"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        Login to view rates & availability
                                      </Link>
                                    </div>
                                  )}
                                </div>

                                {/* Action Buttons */}
                                <div className="flex gap-2 mt-2">
                                  {user ? (
                                    <>
                                      {/* Contact Button - Call or Chat */}
                                      {space.owner_phone ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="flex-1"
                                          onClick={(e) => handleCallOwner(space.owner_phone!, e)}
                                        >
                                          <Phone className="h-4 w-4 mr-2" />
                                          Call Owner
                                        </Button>
                                      ) : (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="flex-1"
                                          onClick={(e) => handleChatOwner(space, e)}
                                        >
                                          <MessageCircle className="h-4 w-4 mr-2" />
                                          Chat Owner
                                        </Button>
                                      )}
                                      
                                      {/* Navigation Button */}
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="flex-1"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          openGoogleMapsNavigation(space.latitude, space.longitude, space.name);
                                        }}
                                      >
                                        <Navigation className="h-4 w-4 mr-2" />
                                        Navigate
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      size="sm"
                                      variant="default"
                                      className="w-full"
                                      asChild
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <Link to="/login">Login for Details</Link>
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          {/* Map View */}
          <div className="hidden lg:block">
            <MapView
              parkingSpaces={parkingSpaces}
              selectedSpaceId={selectedSpaceId}
              onMarkerClick={setSelectedSpaceId}
            />
          </div>
        </div>
      </div>

      {/* Chat Dialog */}
      {chatDialog && (
        <ChatDialog
          open={chatDialog.open}
          onOpenChange={(open) => !open && setChatDialog(null)}
          receiverId={chatDialog.receiverId}
          receiverName={chatDialog.receiverName}
          parkingSpaceId={chatDialog.parkingSpaceId}
          parkingSpaceName={chatDialog.parkingSpaceName}
        />
      )}
    </MainLayout>
  );
};

export default Search;
