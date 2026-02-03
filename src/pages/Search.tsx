import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Search as SearchIcon, MapPin, Car, Navigation, LogIn, UserPlus } from "lucide-react";
import SearchFilters, { ActiveFilters, FilterState } from "@/components/SearchFilters";
import MapView from "@/components/MapView";
import { ChatDialog } from "@/components/ChatDialog";
import { ParkingSpaceCard } from "@/components/ParkingSpaceCard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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
  const [showAuthDialog, setShowAuthDialog] = useState(false);

  // Show auth popup for non-logged-in users after a short delay
  useEffect(() => {
    if (!user) {
      const timer = setTimeout(() => {
        setShowAuthDialog(true);
      }, 2000); // Show after 2 seconds
      return () => clearTimeout(timer);
    }
  }, [user]);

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
                    <ParkingSpaceCard
                      key={space.id}
                      space={space}
                      isLoggedIn={!!user}
                      isSelected={selectedSpaceId === space.id}
                      onMouseEnter={() => setSelectedSpaceId(space.id)}
                      onMouseLeave={() => setSelectedSpaceId(null)}
                      onCallOwner={(phone, e) => handleCallOwner(phone, e)}
                      onChatOwner={(e) => handleChatOwner(space, e)}
                      onNavigate={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openGoogleMapsNavigation(space.latitude, space.longitude, space.name);
                      }}
                    />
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
      {/* Auth Prompt Dialog */}
      <Dialog open={showAuthDialog && !user} onOpenChange={setShowAuthDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="h-14 w-14 bg-primary rounded-2xl flex items-center justify-center shadow-md">
                <Car className="h-7 w-7 text-primary-foreground" />
              </div>
            </div>
            <DialogTitle className="text-xl font-bold text-center">
              Welcome to ParkingSpace
            </DialogTitle>
            <DialogDescription className="text-center pt-2">
              Sign in to access full details, contact owners, and book parking spots instantly.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 mt-4">
            <Button asChild className="h-12 font-semibold">
              <Link to="/login">
                <LogIn className="mr-2 h-4 w-4" />
                Sign In
              </Link>
            </Button>
            <Button variant="outline" asChild className="h-12 font-semibold">
              <Link to="/signup">
                <UserPlus className="mr-2 h-4 w-4" />
                Create Account
              </Link>
            </Button>
            <Button 
              variant="ghost" 
              onClick={() => setShowAuthDialog(false)}
              className="text-muted-foreground"
            >
              Continue Browsing
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default Search;
