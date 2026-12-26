import { useVerifiedIds } from "@/lib/verified";
import { useSpacePartners } from "@/lib/spacePartner";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import PullToRefreshIndicator from "@/components/PullToRefreshIndicator";
import { useSearchParams, Link } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { AI_ENABLED } from "@/lib/features";
import { useAuth } from "@/contexts/AuthContext";
import { Search as SearchIcon, MapPin, Navigation, LogIn, UserPlus, SlidersHorizontal, Sparkles, Loader2 } from "lucide-react";
import { BrandMark } from "@/components/Brand";
import SearchFilters, { ActiveFilters, FilterState, priceMaxFor } from "@/components/SearchFilters";
import { useAppSettings } from "@/hooks/useAppSettings";
import { rpc } from "@/lib/rpc";
import { usePublicPlaces, hasPin, PublicPlace, PlaceKind, PLACE_KINDS, KIND_LABEL } from "@/lib/publicPlaces";
import { CityCountsPublic } from "@/components/CityCounts";
import { LockedMap } from "@/components/LockedMap";
import { useSpaceRatings } from "@/lib/ratings";
import { PublicPlaceCard } from "@/components/PublicPlaceCard";
import { EventParkingSection, EventParkingTeaser } from "@/components/EventParking";
import MapView from "@/components/MapView";
import { ChatDialog } from "@/components/ChatDialog";
import { ParkingSpaceCard } from "@/components/ParkingSpaceCard";
import { CityCombobox } from "@/components/CityCombobox";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

interface City { id: string; name: string; state: string; }

interface ParkingSpace {
  id: string; name: string; address: string; latitude: number; longitude: number;
  hourly_rate: number; min_hourly_rate: number | null; max_hourly_rate: number | null;
  available_slots: number; total_slots: number; car_capacity: number; bike_capacity: number; heavy_vehicle_capacity?: number | null;
  heavy_vehicle_available?: number | null;
  is_covered: boolean; has_cctv: boolean; has_ev_charging: boolean; images: string[];
  parking_type: string | null; parking_category: string | null; owner_id: string;
  owner_phone?: string | null; space_kind?: string | null; max_car_size?: string | null; phone_visibility?: string | null; is_available: boolean; cities: City; distance?: number;
  monthly_enabled?: boolean | null; monthly_price?: number | null; monthly_car_price?: number | null; monthly_bike_price?: number | null; admin_checked?: boolean | null;
}

const filtersFor = (monthly: boolean): FilterState => ({ parkingTypes: [], amenities: [], priceRange: [0, priceMaxFor(monthly)], onlyAvailable: false });

const Search = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const cityParam = searchParams.get("city");

  // Text typed on the home page ("Where are you going?") arrives as ?q=
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const fetchSeq = useRef(0);
  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const verifiedOwners = useVerifiedIds(parkingSpaces.map((p) => p.owner_id));
  const partners = useSpacePartners(parkingSpaces.map((p) => p.id), !!user);
  const { ratings, loaded: ratingsLoaded } = useSpaceRatings(parkingSpaces.map((p) => p.id), !!user);
  const [loading, setLoading] = useState(false);
  // Search includes monthly-pass residential spaces and all commercial directory listings.
  const monthlyOnly = !useAppSettings().settings.hourlyEnabled;
  const priceMax = priceMaxFor(monthlyOnly);
  const defaultFilters = filtersFor(monthlyOnly);
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  useEffect(() => { setFilters(filtersFor(monthlyOnly)); }, [monthlyOnly]);
  // Public parking is a directions-only directory; private spaces are TPS listings with monthly-pass requests.
  const [scope, setScope] = useState<"all" | "public" | "private">("all");
  const [vehicle, setVehicle] = useState<"any" | "car" | "bike" | "lorry">("any");
  // One type of public place at a time: Metro, Railway, Mall…
  const [placeKind, setPlaceKind] = useState<PlaceKind | "all">("all");
  const { places: allPlaces } = usePublicPlaces(true);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [useNearby, setUseNearby] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [chatDialog, setChatDialog] = useState<{
    open: boolean; receiverId: string; receiverName: string; parkingSpaceId: string; parkingSpaceName: string;
  } | null>(null);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [match, setMatch] = useState({
    open: false, destination: "", schedule: "", needs: "", loading: false, result: "", error: "",
  });

  const runMatch = async () => {
    const destination = match.destination.trim();
    const schedule = match.schedule.trim();
    if (!destination || !schedule || match.loading) return;
    setMatch((m) => ({ ...m, loading: true, result: "", error: "" }));
    const { data, error: fnError } = await supabase.functions.invoke("parking-match", {
      body: {
        destination,
        schedule,
        needs: match.needs.trim(),
        candidates: parkingSpaces.slice(0, 40).map((s) => ({
          name: s.name, area: (s.address || "").slice(0, 160), rate: s.hourly_rate, monthly: s.monthly_enabled ? Number(s.monthly_price) || null : null, slots: s.available_slots,
          type: s.parking_type, covered: s.is_covered, ev: s.has_ev_charging, cctv: s.has_cctv,
          distance: s.distance ?? null,
        })),
      },
    });
    if (fnError) {
      let msg = "Couldn't reach the assistant. Please try again.";
      try {
        const body = await (fnError as { context?: Response }).context?.json();
        if (body?.error) msg = body.error;
      } catch { /* keep default */ }
      setMatch((m) => ({ ...m, loading: false, error: msg }));
    } else if (data?.error) {
      setMatch((m) => ({ ...m, loading: false, error: data.error }));
    } else {
      setMatch((m) => ({ ...m, loading: false, result: data?.answer ?? "" }));
    }
  };

  const { containerRef, indicatorStyle, progress, refreshing } = usePullToRefresh({
    onRefresh: async () => { await fetchCities(); await fetchParkingSpaces(); },
  });

  useEffect(() => {
    if (!user) { const timer = setTimeout(() => setShowAuthDialog(true), 2000); return () => clearTimeout(timer); }
  }, [user]);

  useEffect(() => { fetchCities(); }, []);

  useEffect(() => {
    if (cities.length > 0) {
      if (cityParam) {
        const match = cities.find(c => c.name.toLowerCase() === cityParam.toLowerCase() || c.state.toLowerCase() === cityParam.toLowerCase());
        if (match) { setSelectedCity(match.state); return; }
      }
    }
  }, [cityParam, cities]);

  useEffect(() => { fetchParkingSpaces(); }, [selectedCity, filters, useNearby, userLocation, user?.id]);

  const handleNearbyClick = useCallback(() => {
    if (useNearby) { setUseNearby(false); setUserLocation(null); return; }
    setLocationLoading(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setUseNearby(true); setSelectedCity(null); setLocationLoading(false); },
        () => { setLocationLoading(false); alert("Unable to get your location."); },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else { setLocationLoading(false); }
  }, [useNearby]);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const fetchCities = async () => {
    const { data } = await supabase.from("cities").select("*").eq("is_active", true).order("name");
    if (data) setCities(data);
  };

  const stateOptions = useMemo(() => [...new Set(cities.map((city) => city.state).filter(Boolean))].sort().map((state) => ({ id: state, name: state, state })), [cities]);

  const fetchParkingSpaces = async () => {
    // Private listings are available only after sign-in. Avoid anonymous REST
    // requests (and clear stale results immediately on sign-out).
    const mine = ++fetchSeq.current;
    if (!user) {
      setParkingSpaces([]);
      setLoading(false);
      return;
    }
    // Several searches can be running at once (city, filters): only the newest one is shown
    setLoading(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query: any = (supabase.from("parking_spaces") as any).select(`id, owner_id, name, address, latitude, longitude, hourly_rate, min_hourly_rate, max_hourly_rate, available_slots, total_slots, car_capacity, bike_capacity, heavy_vehicle_capacity, heavy_vehicle_rate, is_covered, has_cctv, has_ev_charging, images, parking_type, parking_category, is_available, monthly_enabled, monthly_price, monthly_car_price, monthly_bike_price, admin_checked, space_kind, max_car_size, phone_visibility, cities (id, name, state)`).eq("status", "approved").eq("is_available", true);
    // Leave out spaces the Space Provider has closed for now
    const nowIso = new Date().toISOString();
    query = query.or(`closed_from.is.null,closed_from.gt."${nowIso}",closed_until.lte."${nowIso}"`);
    if (selectedCity) {
      const stateCityIds = cities.filter((city) => city.state === selectedCity).map((city) => city.id);
      if (stateCityIds.length) query = query.in("city_id", stateCityIds);
      else query = query.eq("city_id", "__no_matching_city__");
    }
    // Commas and brackets in the typed text would break the filter, so the text goes in quotes
    const text = searchQuery.trim().replace(/["\\%*]/g, " ").replace(/\s+/g, " ").trim();
    if (text) query = query.or(`name.ilike."%${text}%",address.ilike."%${text}%"`);
    if (filters.parkingTypes.length > 0) query = query.in("parking_type", filters.parkingTypes as any);
    const priceCol = "hourly_rate";
    if (!monthlyOnly && filters.priceRange[0] > 0) query = query.gte(priceCol, filters.priceRange[0]);
    if (!monthlyOnly && filters.priceRange[1] < priceMax) query = query.lte(priceCol, filters.priceRange[1]);
    if (filters.onlyAvailable) query = query.gt("available_slots", 0);
    if (filters.amenities.includes("covered")) query = query.eq("is_covered", true);
    if (filters.amenities.includes("cctv")) query = query.eq("has_cctv", true);
    if (filters.amenities.includes("ev_charging")) query = query.eq("has_ev_charging", true);
    const { data } = await query.order("available_slots", { ascending: false });
    if (mine !== fetchSeq.current) return;
    if (data) {
      let spaces = data as unknown as ParkingSpace[];
      if (useNearby && userLocation) {
        spaces = spaces.map(s => ({ ...s, distance: calculateDistance(userLocation.lat, userLocation.lng, s.latitude, s.longitude) }))
          .filter(s => s.latitude !== 0 && s.longitude !== 0)
          .sort((a, b) => (a.distance || 0) - (b.distance || 0));
      }
      setParkingSpaces(spaces);
    }
    setLoading(false);
  };

  /** Notes the search (city + typed text) so we can show where people are looking. Logged-in people only. */
  const noteSearch = (text: string, cityName: string | null) => {
    if (!user || text.trim().length < 3) return;
    rpc("record_search", { _city: cityName, _query: text }).then(() => undefined, () => undefined);
  };
  // A search typed on the home screen arrives as ?q=
  useEffect(() => { noteSearch(searchParams.get("q") ?? "", null); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user?.id]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchParkingSpaces();
    noteSearch(searchQuery, useNearby ? null : cities.find((c) => c.id === selectedCity)?.name ?? null);
  };

  const handleRemoveFilter = (type: string, value?: string) => {
    const nf = { ...filters };
    if (type === "parkingType") nf.parkingTypes = nf.parkingTypes.filter(t => t !== value);
    else if (type === "amenity") nf.amenities = nf.amenities.filter(a => a !== value);
    else if (type === "available") nf.onlyAvailable = false;
    else if (type === "price") nf.priceRange = [0, priceMax];
    setFilters(nf);
  };

  const openGoogleMapsNavigation = (lat: number, lng: number, name: string) => {
    // destination_place_id must be a Google place ID, not a name; a name there
    // can make Google Maps fail to find the place, so send the pin only.
    window.location.assign(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
  };

  const handleCallOwner = (phone: string, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!user) { window.location.href = "/login"; return; }
    if (phone && /^(\+91)?[6-9]\d{9}$/.test(phone.replace(/\s/g, ""))) window.location.href = `tel:${encodeURIComponent(phone)}`;
  };

  const handleChatOwner = (space: ParkingSpace, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!user) { window.location.href = "/login"; return; }
    // My own space: open my chats instead of a chat with myself
    if (space.owner_id === user.id) { window.location.href = "/messages"; return; }
    setChatDialog({ open: true, receiverId: space.owner_id, receiverName: partners[space.id]?.name || "Space Provider", parkingSpaceId: space.id, parkingSpaceName: space.name });
  };

  const selectedCityName = selectedCity || "Location";
  const selectedStateCityNames = new Set(cities.filter((city) => city.state === selectedCity).map((city) => city.name.toLowerCase()));

  // Private spaces after the Car / Bike choice
  const shownSpaces = useMemo(() => parkingSpaces.filter((sp) => {
    // Lorry listings use hourly heavy-vehicle pricing, independently of the
    // app-wide monthly-pass setting used for car and bike listings.
    if (vehicle === "lorry") return (sp.heavy_vehicle_capacity ?? 0) > 0;
    const acceptsVehicle = vehicle === "any" ? true : vehicle === "car" ? (sp.car_capacity ?? 0) > 0 || !((sp.bike_capacity ?? 0) > 0) : (sp.bike_capacity ?? 0) > 0;
    if (monthlyOnly && (sp.heavy_vehicle_capacity ?? 0) > 0) return false;
    if (!acceptsVehicle) return false;
    if (!monthlyOnly || !sp.monthly_enabled) return true;
    const prices = vehicle === "bike" ? [Number(sp.monthly_bike_price)]
      : vehicle === "car" ? [Number(sp.monthly_car_price)]
      : [Number(sp.monthly_car_price), Number(sp.monthly_bike_price)];
    return prices.some(price => price > 0 && price >= filters.priceRange[0] && price <= filters.priceRange[1]);
  }), [parkingSpaces, vehicle, monthlyOnly, filters.priceRange]);

  // Public places: same city and search text; "No" for the chosen vehicle is left out
  const shownPlaces = useMemo(() => {
    const text = searchQuery.trim().toLowerCase();
    let list: PublicPlace[] = allPlaces.filter((pl) =>
      !pl.is_hidden &&
      (placeKind === "all" || pl.kind === placeKind) &&
      (useNearby || (!!selectedCity && selectedStateCityNames.has(pl.city.toLowerCase()))) &&
      (!text || pl.name.toLowerCase().includes(text) || (pl.where_text ?? "").toLowerCase().includes(text)) &&
      (vehicle === "any" || pl[vehicle] !== "no"));
    if (useNearby && userLocation) {
      list = list
        .map((pl) => ({ ...pl, distance: hasPin(pl) ? calculateDistance(userLocation.lat, userLocation.lng, pl.latitude, pl.longitude) : undefined }))
        .sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9));
    } else {
      list = [...list].sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || a.name.localeCompare(b.name));
    }
    return list;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allPlaces, cities, selectedCity, searchQuery, vehicle, useNearby, userLocation, placeKind]);
  // Only offer the types that exist in the chosen city
  const kindsHere = useMemo(() => {
    const present = new Set(allPlaces.filter((pl) => !pl.is_hidden && (!selectedCity || useNearby || selectedStateCityNames.has(pl.city.toLowerCase()))).map((pl) => pl.kind));
    return PLACE_KINDS.filter((k) => present.has(k));
  }, [allPlaces, cities, selectedCity, useNearby, selectedStateCityNames]);

  return (
    <>
      <div className="fixed inset-0 bg-background -z-10" />
      <MainLayout hideFooter>
        <div className="relative flex w-full min-w-0 max-w-full overflow-x-clip h-[calc(100dvh-3.5rem)] min-h-0 flex-col lg:h-auto lg:min-h-[calc(100vh-3.5rem)]">
          {/* Search and filters */}
          <div className="relative z-10 border-b border-border/50 bg-background px-3 py-3 sm:px-5 sm:py-4">
            <form onSubmit={handleSearch} className="container w-full min-w-0 max-w-full">
              <section className="relative overflow-hidden rounded-2xl border border-blue-500/20 bg-gradient-to-br from-slate-950 via-slate-950 to-blue-950/50 p-3 shadow-[0_12px_36px_-24px_rgba(37,99,235,0.45)] sm:p-5">
                <div className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full bg-blue-500/10 blur-3xl" />
                <div className="relative">
                  <div className="mb-3 flex items-center gap-3 sm:mb-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/25 sm:h-12 sm:w-12">
                      <MapPin className="h-5 w-5 sm:h-6 sm:w-6" />
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-base font-bold tracking-tight text-white sm:text-xl">Find Parking Spaces</h1>
                      <p className="text-xs text-blue-100/70 sm:text-sm">Public parking: charges may apply; pay the operator. Private spaces: request a 30-day pass.</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="flex min-w-0 flex-1 flex-col overflow-visible rounded-xl border border-blue-400/30 bg-slate-950/80 focus-within:border-blue-400/70 sm:flex-row sm:overflow-hidden">
                      <div className="w-full min-w-0 border-b border-blue-400/20 px-1.5 sm:w-auto sm:shrink-0 sm:border-b-0 sm:border-r sm:px-2">
                        <CityCombobox
                          cities={stateOptions}
                          value={useNearby ? null : selectedCity}
                          onChange={(stateName) => { setUseNearby(false); setUserLocation(null); setSelectedCity(stateName); }}
                          placeholder="Search states by name..."
                          className="h-11 w-full justify-between border-0 bg-transparent px-2 text-sm text-white shadow-none hover:bg-white/5 sm:h-12 sm:w-[190px] sm:justify-start sm:text-sm"
                        />
                      </div>
                      <div className="relative min-w-0 flex-1">
                        <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-200/70 sm:left-3" />
                        <Input
                          placeholder={`Search in ${useNearby ? "nearby" : selectedCityName}...`}
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="h-11 rounded-none border-0 bg-transparent pl-8 text-sm text-white shadow-none placeholder:text-slate-400 focus-visible:ring-0 sm:h-12 sm:pl-10 sm:text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button type="submit" disabled={loading} className="h-11 flex-1 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-500 sm:h-12 sm:flex-none sm:px-6 sm:text-sm">
                        <SearchIcon className="mr-1.5 h-4 w-4" /> Search
                      </Button>
                      <div className="[&>button]:h-11 [&>button]:rounded-xl [&>button]:border-blue-400/30 [&>button]:bg-slate-950/70 [&>button]:text-white [&>button]:hover:bg-white/10 sm:[&>button]:h-12">
                        <SearchFilters filters={filters} onFiltersChange={setFilters} onClearFilters={() => setFilters(defaultFilters)} monthly={monthlyOnly} />
                      </div>
                      <Button
                        type="button"
                        variant={useNearby ? "default" : "outline"}
                        onClick={handleNearbyClick}
                        disabled={locationLoading}
                        className="h-11 rounded-xl border-blue-400/30 bg-slate-950/70 px-3 text-xs text-white hover:bg-white/10 sm:h-12"
                        aria-label="Find parking near me"
                      >
                        {locationLoading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Navigation className="h-4 w-4" />}
                        <span className="ml-1.5 sm:inline">Nearby</span>
                      </Button>
                    </div>
                  </div>

                  {useNearby && <p className="mt-2 text-xs font-medium text-blue-200">Showing parking near your current location</p>}
                  <ActiveFilters filters={filters} onRemoveFilter={handleRemoveFilter} monthly={monthlyOnly} />

                  <div className="mt-3 flex flex-col gap-2.5 sm:mt-4 sm:flex-row sm:items-center sm:gap-3">
                    <div role="tablist" aria-label="What to show" className="flex w-fit max-w-full flex-shrink-0 gap-1 overflow-x-auto rounded-full border border-white/10 bg-slate-900/80 p-1">
                      {([["all", "All parking"], ["public", "Public · Charges may apply"], ["private", "Private · Monthly pass"]] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={scope === key}
                          onClick={() => setScope(key)}
                          className={`rounded-full px-3 py-2 text-[11px] font-semibold whitespace-nowrap transition-all sm:px-4 sm:text-xs ${scope === key ? "bg-blue-600 text-white shadow-md shadow-blue-600/20" : "text-slate-300 hover:bg-white/5"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      {([["car", "Car"], ["bike", "Bike"], ["lorry", "Lorry"]] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={vehicle === key}
                          onClick={() => setVehicle((v) => (v === key ? "any" : key))}
                          className={`flex-shrink-0 rounded-full border px-4 py-2 text-[11px] font-semibold transition-all sm:text-xs ${vehicle === key ? "border-blue-400 bg-blue-600 text-white" : "border-white/15 bg-slate-900/70 text-slate-200 hover:border-blue-400/50"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end lg:hidden">
                    <Button type="button" size="sm" variant="outline" onClick={() => setMobileMapOpen((open) => !open)} className="h-9 rounded-xl">
                      <MapPin className="mr-1.5 h-4 w-4" />{mobileMapOpen ? "Show parking list" : "Show map"}
                    </Button>
                  </div>
                  {user && scope !== "private" && kindsHere.length > 1 && (
                    <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-hide" role="group" aria-label="Type of public parking">
                      <span className="hidden shrink-0 text-xs font-semibold text-blue-100/80 sm:inline">Parking type:</span>
                      {(["all", ...kindsHere] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={placeKind === k}
                          onClick={() => setPlaceKind(k)}
                          className={`flex-shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-all sm:px-4 sm:py-2 sm:text-xs ${placeKind === k ? "border-blue-400 bg-blue-600 text-white shadow-sm" : "border-white/15 bg-slate-900/70 text-slate-300 hover:border-blue-400/50 hover:text-white"}`}
                        >
                          {k === "all" ? "All types" : KIND_LABEL[k]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </form>
          </div>

          {/* Content */}
          <div className="grid w-full min-w-0 max-w-full min-h-0 flex-1 grid-cols-1 overflow-x-clip lg:flex-none lg:grid-cols-2 lg:items-stretch lg:overflow-visible">
            <div ref={containerRef} className={`${mobileMapOpen ? "hidden lg:block" : "block"} w-full min-w-0 max-w-full min-h-0 overscroll-contain scroll-smooth scrollbar-hide pb-24 lg:overflow-visible lg:pb-0`}>
              <PullToRefreshIndicator indicatorStyle={indicatorStyle} progress={progress} refreshing={refreshing} />
              <div className="w-full min-w-0 max-w-full p-3 space-y-3 sm:p-5">
                {!user && (
                  <div className="rounded-3xl border border-border bg-card p-6 text-center">
                    <h2 className="font-display text-xl font-bold">Two types of parking</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Public parking locations are for information and directions only; charges may apply and are paid to the operator. Private spaces are listed by Space Providers and can be requested with a 30-day pass.</p>
                    <div className="mt-4"><EventParkingTeaser /></div>
                    <LockedMap className="mt-4 text-left" />
                    <div className="mt-4 flex justify-center"><CityCountsPublic /></div>
                    <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                      <Button asChild className="h-11 rounded-xl px-6 font-semibold"><Link to="/signup"><UserPlus className="mr-2 h-4 w-4" />Sign up free</Link></Button>
                      <Button asChild variant="outline" className="h-11 rounded-xl px-6 font-semibold"><Link to="/login"><LogIn className="mr-2 h-4 w-4" />Log in</Link></Button>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">Takes under a minute: full name, mobile number and a password.</p>
                  </div>
                )}

                {/* Event parking on now, for the chosen city (or every city) */}
                {user && scope !== "private" && (
                  <EventParkingSection mode="live" city={null} />
                )}

                {user && scope !== "public" && (loading ? (
                  <div className="space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="rounded-2xl bg-card border border-border/40 p-4 animate-pulse">
                        <div className="flex gap-4">
                          <div className="h-[72px] w-[72px] rounded-xl bg-muted" />
                          <div className="flex-1 space-y-3 py-1">
                            <div className="h-4 bg-muted rounded-lg w-3/4" />
                            <div className="h-3 bg-muted rounded-lg w-1/2" />
                            <div className="flex gap-2">
                              <div className="h-5 bg-muted rounded-full w-12" />
                              <div className="h-5 bg-muted rounded-full w-8" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : shownSpaces.length === 0 ? (
                  scope === "all" && shownPlaces.length > 0 ? (
                    <p className="px-1 text-sm text-muted-foreground">No private parking spaces are listed here yet. Public parking locations are shown below for directions only.</p>
                  ) :
                  <div className="flex flex-col items-center justify-center py-20">
                    <div className="h-16 w-16 rounded-2xl bg-accent flex items-center justify-center mb-4">
                      <MapPin className="h-7 w-7 text-accent-foreground" />
                    </div>
                    <h3 className="font-display font-semibold text-lg mb-1">No spots found</h3>
                    <p className="text-sm text-muted-foreground text-center max-w-[240px]">
                      {selectedCity ? "Try a different area or adjust your filters." : "Select a state to see parking spots."}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between px-1">
                      <p className="text-xs text-muted-foreground font-medium">
                        {shownSpaces.length} private parking space{shownSpaces.length !== 1 ? "s" : ""} · {vehicle === "lorry" ? "hourly lorry parking" : "monthly pass"}
                      </p>
                      {AI_ENABLED && (
                      <button
                        type="button"
                        onClick={() => setMatch((m) => ({ ...m, open: true, error: "", result: "" }))}
                        disabled={loading || parkingSpaces.length === 0}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> AI match
                      </button>
                      )}
                    </div>
                    {shownSpaces.map(space => (
                      <ParkingSpaceCard
                        key={space.id}
                        space={{
                          ...space,
                          owner_verified: verifiedOwners.has(space.owner_id),
                          rating: ratingsLoaded ? ratings[space.id] ?? null : undefined,
                          owner_name: partners[space.id]?.name ?? null,
                          owner_email_verified: partners[space.id]?.email_verified ?? false,
                          owner_phone: partners[space.id]?.phone ?? null,
                        }}
                        isLoggedIn={!!user}
                        monthlyOnly={monthlyOnly && vehicle !== "lorry"}
                        selectedVehicle={vehicle}
                        isSelected={selectedSpaceId === space.id}
                        onMouseEnter={() => setSelectedSpaceId(space.id)}
                        onMouseLeave={() => setSelectedSpaceId(null)}
                        onCallOwner={(phone, e) => handleCallOwner(phone, e)}
                        onChatOwner={(e) => handleChatOwner(space, e)}
                        onNavigate={(e) => { e.preventDefault(); e.stopPropagation(); openGoogleMapsNavigation(space.latitude, space.longitude, space.name); }}
                      />
                    ))}
                  </>
                ))}

                {/* Public parking: information and Directions only */}
                {scope !== "private" && (
                  user ? (
                    shownPlaces.length > 0 ? (
                      <>
                        <div className="px-1 pt-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {shownPlaces.length} public parking location{shownPlaces.length !== 1 ? "s" : ""} · directions only · charges may apply · pay operator · not bookable on TPS
                          </p>
                        </div>
                        {shownPlaces.map((pl) => <PublicPlaceCard key={pl.id} place={pl} />)}
                        <p className="px-1 text-[11px] text-muted-foreground">Some station locations © OpenStreetMap contributors.</p>
                      </>
                    ) : scope === "public" ? (
                      <p className="px-1 py-10 text-center text-sm text-muted-foreground">No public parking locations found. Try another area or search term.</p>
                    ) : null
                  ) : null
                )}
              </div>
            </div>

            <div className="hidden min-h-[600px] lg:block lg:h-full">
              {user ? <MapView
                parkingSpaces={scope === "public" ? [] : shownSpaces}
                publicPlaces={scope === "private" ? [] : shownPlaces}
                selectedSpaceId={selectedSpaceId}
                onMarkerClick={setSelectedSpaceId}
                monthlyOnly={monthlyOnly}
              /> : (
                <div className="flex h-full items-center justify-center bg-muted/40 p-8 text-center text-sm text-muted-foreground">
                  The map shows parking places after you sign up or log in.
                </div>
              )}
            </div>
          </div>
        </div>

        {match.open && (
          <Dialog open={match.open} onOpenChange={(open) => setMatch((m) => ({ ...m, open }))}>
            <DialogContent className="sm:max-w-md rounded-3xl">
              <DialogHeader>
                <DialogTitle className="font-display flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" /> Smart Parking Match
                </DialogTitle>
                <DialogDescription>
                  Describe where you're headed and when — we'll suggest the best spots from your current results.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3.5">
                <Input
                  value={match.destination}
                  onChange={(e) => setMatch((m) => ({ ...m, destination: e.target.value }))}
                  placeholder="Destination — e.g. HITEC City, Madhapur"
                  maxLength={200}
                  className="h-11 rounded-xl bg-background"
                />
                <Input
                  value={match.schedule}
                  onChange={(e) => setMatch((m) => ({ ...m, schedule: e.target.value }))}
                  placeholder="Schedule — e.g. Today 6 PM, or Tomorrow 9 AM–2 PM"
                  maxLength={200}
                  className="h-11 rounded-xl bg-background"
                />
                <Input
                  value={match.needs}
                  onChange={(e) => setMatch((m) => ({ ...m, needs: e.target.value }))}
                  placeholder="Needs (optional) — e.g. Covered, EV charging, under ₹50/hr"
                  maxLength={300}
                  className="h-11 rounded-xl bg-background"
                />
                <Button
                  onClick={runMatch}
                  disabled={match.loading || !match.destination.trim() || !match.schedule.trim()}
                  className="w-full h-12 rounded-xl font-semibold bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity"
                >
                  {match.loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                  Find my best spots
                </Button>
                {match.error && <p className="text-sm text-destructive">{match.error}</p>}
                {match.result && (
                  <div className="rounded-2xl border border-border/60 bg-card p-4 text-sm whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                    {match.result}
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}

        {chatDialog && (
          <ChatDialog open={chatDialog.open} onOpenChange={(open) => !open && setChatDialog(null)} receiverId={chatDialog.receiverId} receiverName={chatDialog.receiverName} parkingSpaceId={chatDialog.parkingSpaceId} parkingSpaceName={chatDialog.parkingSpaceName} />
        )}

        <Dialog open={showAuthDialog && !user} onOpenChange={setShowAuthDialog}>
          <DialogContent className="sm:max-w-sm rounded-3xl">
            <DialogHeader className="text-center items-center">
              <div className="flex justify-center mb-3">
                <BrandMark size="lg" />
              </div>
              <DialogTitle className="font-display text-xl font-bold text-center">Welcome to TheParkingSpace</DialogTitle>
              <DialogDescription className="text-center text-sm">Sign in to book spots and contact Space Providers.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2.5 mt-3">
              <Button asChild className="h-11 font-semibold rounded-xl bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity">
                <Link to="/login"><LogIn className="mr-2 h-4 w-4" />Sign In</Link>
              </Button>
              <Button variant="outline" asChild className="h-11 font-semibold rounded-xl">
                <Link to="/signup"><UserPlus className="mr-2 h-4 w-4" />Create Account</Link>
              </Button>
              <Button variant="ghost" onClick={() => setShowAuthDialog(false)} className="text-muted-foreground text-sm">
                Continue Browsing
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </MainLayout>
    </>
  );
};

export default Search;
