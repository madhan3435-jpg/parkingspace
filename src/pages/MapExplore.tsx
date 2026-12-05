import { tidyText } from "@/lib/utils";
import { parkingImage } from "@/lib/spaceImages";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleMap, useJsApiLoader, Marker, MarkerClusterer, TrafficLayer } from "@react-google-maps/api";
import type { Clusterer } from "@react-google-maps/marker-clusterer";
import { GOOGLE_MAPS_LIBRARIES } from "@/lib/mapLibraries";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings } from "@/hooks/useAppSettings";
import { usePublicPlaces, hasPin, PublicPlace } from "@/lib/publicPlaces";
import { PublicPlaceCard } from "@/components/PublicPlaceCard";
import { useAuth } from "@/contexts/AuthContext";
import { Header } from "@/components/layout/Header";
import { BottomNav } from "@/components/layout/BottomNav";
import { LockedMap } from "@/components/LockedMap";
import { Button } from "@/components/ui/button";
import {
  MapPin, Navigation, Locate, Plus, Minus, Crosshair, Layers, Car,
  Zap, Shield, Star, Clock, CarFront, Bike, Loader2, X, Search as SearchIcon, RotateCw,
} from "lucide-react";

interface City { id: string; name: string; state: string; }
interface Space {
  id: string; name: string; address: string; latitude: number; longitude: number;
  hourly_rate: number | null; min_hourly_rate: number | null; max_hourly_rate: number | null;
  available_slots: number; total_slots: number; car_capacity: number; bike_capacity: number;
  is_covered: boolean; has_cctv: boolean; has_ev_charging: boolean; images: string[] | null;
  parking_type: string | null; operating_hours_start: string | null; operating_hours_end: string | null;
  cities?: City | null; distance?: number; rating?: number; review_count?: number;
  monthly_enabled?: boolean | null; monthly_price?: number | null; monthly_car_price?: number | null; monthly_bike_price?: number | null;
}

const PRIMARY = "#2563EB";
const MUTED = "#94a3b8";
const defaultCenter = { lat: 17.385, lng: 78.4867 };

const containerStyle = { width: "100%", height: "100%" };

// Custom branded parking marker as an SVG data URL
const markerIcon = (available: boolean, selected: boolean) => {
  const color = available ? PRIMARY : MUTED;
  const scale = selected ? 1.18 : 1;
  const w = 44 * scale;
  const h = 56 * scale;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 44 56">
      <defs>
        <filter id="s" x="-40%" y="-30%" width="180%" height="180%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="rgba(0,0,0,0.28)"/>
        </filter>
      </defs>
      <path filter="url(#s)" d="M22 2C11.5 2 3 10.4 3 20.9 3 34.5 22 54 22 54s19-19.5 19-33.1C41 10.4 32.5 2 22 2z" fill="${color}"/>
      <circle cx="22" cy="20.5" r="13" fill="#ffffff"/>
      <text x="22" y="26" font-family="'Space Grotesk', system-ui, sans-serif" font-size="16" font-weight="700" fill="${color}" text-anchor="middle">P</text>
    </svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new google.maps.Size(w, h),
    anchor: new google.maps.Point(w / 2, h),
  } as google.maps.Icon;
};

const calcDistance = (a: { lat: number; lng: number }, lat: number, lng: number) => {
  const R = 6371;
  const dLat = (lat - a.lat) * (Math.PI / 180);
  const dLon = (lng - a.lng) * (Math.PI / 180);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * (Math.PI / 180)) * Math.cos(lat * (Math.PI / 180)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

type FilterKey = "available" | "lowest" | "ev" | "covered" | "two" | "four" | "nearby";
const FILTERS: { key: FilterKey; label: string; icon: typeof Zap }[] = [
  { key: "available", label: "Available Now", icon: Clock },
  { key: "lowest", label: "Lowest Price", icon: Star },
  { key: "ev", label: "EV Charging", icon: Zap },
  { key: "covered", label: "Covered", icon: Shield },
  { key: "two", label: "Two Wheeler", icon: Bike },
  { key: "four", label: "Four Wheeler", icon: CarFront },
  { key: "nearby", label: "Nearby <1km", icon: Locate },
];

const FullMap = () => {
  const { user } = useAuth();
  // Hourly booking off = monthly passes only
  const monthlyOnly = !useAppSettings().settings.hourlyEnabled;
  // Public parking places (information only): blue dots on the map
  const { places: publicPlaces } = usePublicPlaces(!!user);
  const [showPublic, setShowPublic] = useState(true);
  const [selectedPlace, setSelectedPlace] = useState<PublicPlace | null>(null);
  const navigate = useNavigate();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: apiKey || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const mapRef = useRef<google.maps.Map | null>(null);
  const cacheRef = useRef<Space[] | null>(null);
  const [allSpaces, setAllSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [selected, setSelected] = useState<Space | null>(null);
  const [activeFilters, setActiveFilters] = useState<Set<FilterKey>>(new Set());
  const [bounds, setBounds] = useState<google.maps.LatLngBounds | null>(null);
  const [showSearchArea, setShowSearchArea] = useState(false);
  const [traffic, setTraffic] = useState(false);
  const [satellite, setSatellite] = useState(false);

  // Request location on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, []);

  const fetchSpaces = useCallback(async () => {
    if (cacheRef.current) { setAllSpaces(cacheRef.current); setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase
      .from("parking_spaces")
      .select(`id, name, address, latitude, longitude, hourly_rate, min_hourly_rate, max_hourly_rate, available_slots, total_slots, car_capacity, bike_capacity, is_covered, has_cctv, has_ev_charging, images, parking_type, operating_hours_start, operating_hours_end, monthly_enabled, monthly_price, monthly_car_price, monthly_bike_price, cities (id, name, state)`)
      .eq("status", "approved")
      .eq("is_available", true)
      // Leave out spaces the space partner has closed for now
      .or(`closed_from.is.null,closed_from.gt."${new Date().toISOString()}",closed_until.lte."${new Date().toISOString()}"`);

    let spaces = (data || []) as unknown as Space[];
    spaces = spaces.filter((s) => s.latitude && s.longitude);

    // Ratings aggregation
    const ids = spaces.map((s) => s.id);
    if (ids.length) {
      const { data: reviews } = await supabase.from("reviews").select("parking_space_id, rating").in("parking_space_id", ids);
      const agg: Record<string, { sum: number; n: number }> = {};
      (reviews || []).forEach((r: any) => {
        agg[r.parking_space_id] = agg[r.parking_space_id] || { sum: 0, n: 0 };
        agg[r.parking_space_id].sum += r.rating; agg[r.parking_space_id].n += 1;
      });
      spaces = spaces.map((s) => agg[s.id] ? { ...s, rating: agg[s.id].sum / agg[s.id].n, review_count: agg[s.id].n } : s);
    }

    cacheRef.current = spaces;
    setAllSpaces(spaces);
    setLoading(false);
  }, []);

  useEffect(() => { fetchSpaces(); }, [fetchSpaces]);

  // Attach distance when we know user location
  const spacesWithDistance = useMemo(() => {
    if (!userLocation) return allSpaces;
    return allSpaces.map((s) => ({ ...s, distance: calcDistance(userLocation, s.latitude, s.longitude) }));
  }, [allSpaces, userLocation]);

  // Filtered set
  const filtered = useMemo(() => {
    let list = [...spacesWithDistance];
    if (monthlyOnly) list = list.filter((s) => s.monthly_enabled && (Number(s.monthly_car_price ?? s.monthly_price) > 0 || Number(s.monthly_bike_price ?? s.monthly_price) > 0));
    if (activeFilters.has("available")) list = list.filter((s) => s.available_slots > 0);
    if (activeFilters.has("ev")) list = list.filter((s) => s.has_ev_charging);
    if (activeFilters.has("covered")) list = list.filter((s) => s.is_covered);
    if (activeFilters.has("two")) list = list.filter((s) => (s.bike_capacity ?? 0) > 0);
    if (activeFilters.has("four")) list = list.filter((s) => (s.car_capacity ?? 0) > 0 || !((s.bike_capacity ?? 0) > 0));
    if (activeFilters.has("nearby")) list = list.filter((s) => (s.distance ?? Infinity) < 1);
    const priceOf = (s: Space) => monthlyOnly ? Math.min(...[Number(s.monthly_car_price ?? s.monthly_price), Number(s.monthly_bike_price ?? s.monthly_price)].filter(v => v > 0)) : (s.hourly_rate ?? 1e9);
    if (activeFilters.has("lowest")) list.sort((a, b) => priceOf(a) - priceOf(b));
    return list;
  }, [spacesWithDistance, activeFilters, monthlyOnly]);

  // Visible (within current map bounds)
  const visible = useMemo(() => {
    if (!bounds) return filtered;
    return filtered.filter((s) => bounds.contains(new google.maps.LatLng(s.latitude, s.longitude)));
  }, [filtered, bounds]);

  const center = useMemo(() => userLocation || defaultCenter, [userLocation]);

  const onLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
    setBounds(map.getBounds() || null);
  }, []);

  const handleIdle = useCallback(() => {
    if (mapRef.current) setBounds(mapRef.current.getBounds() || null);
  }, []);

  const toggleFilter = (k: FilterKey) =>
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const recenter = () => {
    if (!mapRef.current) return;
    if (userLocation) { mapRef.current.panTo(userLocation); mapRef.current.setZoom(14); }
    else requestLocation();
  };

  const requestLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(loc);
        mapRef.current?.panTo(loc);
        mapRef.current?.setZoom(14);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const zoom = (delta: number) => {
    if (!mapRef.current) return;
    mapRef.current.setZoom((mapRef.current.getZoom() || 13) + delta);
  };

  const searchThisArea = () => {
    if (mapRef.current) setBounds(mapRef.current.getBounds() || null);
    setShowSearchArea(false);
  };

  const fmtTime = (t: string | null) => (t ? t.slice(0, 5) : null);
  const priceLabel = (s: Space) =>
    monthlyOnly ? [Number(s.monthly_car_price ?? s.monthly_price) > 0 ? `Car ₹${Number(s.monthly_car_price ?? s.monthly_price).toLocaleString("en-IN")}` : "", Number(s.monthly_bike_price ?? s.monthly_price) > 0 && (s.bike_capacity ?? 0) > 0 ? `Bike ₹${Number(s.monthly_bike_price ?? s.monthly_price).toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ") :
    s.min_hourly_rate && s.max_hourly_rate ? `₹${s.min_hourly_rate}–₹${s.max_hourly_rate}` : s.hourly_rate ? `₹${s.hourly_rate}` : "—";

  // Missing API key / errors
  if (!apiKey || loadError) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="flex-1 flex items-center justify-center p-8 pb-24 md:pb-8">
          <div className="text-center max-w-xs">
            <div className="h-16 w-16 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-4">
              <MapPin className="h-7 w-7 text-accent-foreground" />
            </div>
            <h3 className="font-display font-semibold text-lg mb-1">Map unavailable</h3>
            <p className="text-sm text-muted-foreground">We couldn't load the map right now. Please try again later.</p>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      <Header />

      <div className="relative flex-1 overflow-hidden">
        {/* Map */}
        {isLoaded ? (
          <GoogleMap
            mapContainerStyle={containerStyle}
            center={center}
            zoom={13}
            onLoad={onLoad}
            onIdle={handleIdle}
            onDragStart={() => setShowSearchArea(true)}
            onClick={() => setSelected(null)}
            mapTypeId={satellite ? "hybrid" : "roadmap"}
            options={{
              disableDefaultUI: true,
              clickableIcons: false,
              gestureHandling: "greedy",
              styles: satellite ? undefined : [
                { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
                { featureType: "transit", elementType: "labels", stylers: [{ visibility: "off" }] },
              ],
            }}
          >
            {traffic && <TrafficLayer />}

            {userLocation && (
              <Marker
                position={userLocation}
                icon={{
                  path: google.maps.SymbolPath.CIRCLE,
                  fillColor: "#2563eb",
                  fillOpacity: 1,
                  strokeColor: "#ffffff",
                  strokeWeight: 3,
                  scale: 7,
                }}
                title="You are here"
                zIndex={999}
              />
            )}

            <MarkerClusterer
              options={{
                averageCenter: true,
                gridSize: 50,
                styles: [1, 2, 3].map((i) => ({
                  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
                    `<svg xmlns="http://www.w3.org/2000/svg" width="${40 + i * 8}" height="${40 + i * 8}" viewBox="0 0 ${40 + i * 8} ${40 + i * 8}"><circle cx="${(40 + i * 8) / 2}" cy="${(40 + i * 8) / 2}" r="${(40 + i * 8) / 2 - 3}" fill="${PRIMARY}" fill-opacity="0.92" stroke="#fff" stroke-width="3"/></svg>`
                  )}`,
                  width: 40 + i * 8,
                  height: 40 + i * 8,
                  textColor: "#ffffff",
                  textSize: 13,
                })),
              }}
            >
              {(clusterer: Clusterer) => (
                <>
                  {visible.map((s) => (
                    <Marker
                      key={s.id}
                      position={{ lat: s.latitude, lng: s.longitude }}
                      icon={markerIcon(s.available_slots > 0, selected?.id === s.id)}
                      clusterer={clusterer}
                      animation={selected?.id === s.id ? google.maps.Animation.BOUNCE : undefined}
                      zIndex={selected?.id === s.id ? 500 : undefined}
                      onClick={() => { setSelectedPlace(null); setSelected(s); mapRef.current?.panTo({ lat: s.latitude, lng: s.longitude }); }}
                    />
                  ))}
                </>
              )}
            </MarkerClusterer>
            {showPublic && publicPlaces.filter((pl) => !pl.is_hidden).filter(hasPin).map((pl) => (
              <Marker
                key={`pp-${pl.id}`}
                position={{ lat: pl.latitude, lng: pl.longitude }}
                title={pl.name}
                icon={{
                  path: google.maps.SymbolPath.CIRCLE,
                  fillColor: "#0284C7",
                  fillOpacity: pl.confirmed ? 0.95 : 0.4,
                  strokeColor: "#ffffff",
                  strokeWeight: 2,
                  scale: selectedPlace?.id === pl.id ? 10 : 7,
                }}
                zIndex={selectedPlace?.id === pl.id ? 400 : 1}
                onClick={() => { setSelected(null); setSelectedPlace(pl); mapRef.current?.panTo({ lat: pl.latitude, lng: pl.longitude }); }}
              />
            ))}
          </GoogleMap>
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-muted/40">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        )}

        {/* Filter chips */}
        <div className="absolute top-3 inset-x-0 z-20 pointer-events-none">
          <div className="flex gap-2 overflow-x-auto scrollbar-hide px-4 pb-1 pointer-events-auto">
            {user && publicPlaces.length > 0 && (
              <button
                onClick={() => { setShowPublic((v) => !v); setSelectedPlace(null); }}
                aria-pressed={showPublic}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all shadow-sm border ${
                  showPublic ? "bg-sky-600 text-white border-transparent" : "bg-card/95 backdrop-blur-md text-foreground border-border/60"
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full border border-white bg-sky-400" />
                Public parking
              </button>
            )}
            {FILTERS.map(({ key, label, icon: Icon }) => {
              const on = activeFilters.has(key);
              return (
                <button
                  key={key}
                  onClick={() => toggleFilter(key)}
                  className={`flex-shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all shadow-sm border ${
                    on
                      ? "bg-gradient-primary text-primary-foreground border-transparent shadow-primary"
                      : "bg-card/95 backdrop-blur-md text-foreground border-border/60 hover:border-primary/40"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search this area */}
        <AnimatePresence>
          {showSearchArea && (
            <motion.button
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              onClick={searchThisArea}
              className="absolute top-16 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 rounded-full bg-card/95 backdrop-blur-md border border-border/60 px-4 py-2.5 text-xs font-semibold shadow-lg"
            >
              <RotateCw className="h-3.5 w-3.5 text-primary" />
              Search this area
            </motion.button>
          )}
        </AnimatePresence>

        {/* Right-side controls */}
        <div className="absolute right-3 bottom-28 md:bottom-8 z-20 flex flex-col gap-2">
          <div className="flex flex-col rounded-2xl overflow-hidden bg-card/95 backdrop-blur-md border border-border/60 shadow-lg">
            <button onClick={() => zoom(1)} className="h-10 w-10 flex items-center justify-center hover:bg-accent transition-colors" aria-label="Zoom in">
              <Plus className="h-4 w-4" />
            </button>
            <div className="h-px bg-border/60" />
            <button onClick={() => zoom(-1)} className="h-10 w-10 flex items-center justify-center hover:bg-accent transition-colors" aria-label="Zoom out">
              <Minus className="h-4 w-4" />
            </button>
          </div>
          <button onClick={recenter} className="h-10 w-10 rounded-2xl flex items-center justify-center bg-card/95 backdrop-blur-md border border-border/60 shadow-lg hover:bg-accent transition-colors" aria-label="Recenter">
            <Crosshair className="h-4 w-4 text-primary" />
          </button>
          <button onClick={requestLocation} className="h-10 w-10 rounded-2xl flex items-center justify-center bg-gradient-primary text-primary-foreground shadow-primary hover:opacity-95 transition-opacity" aria-label="My location">
            <Locate className="h-4 w-4" />
          </button>
        </div>

        {/* Top-right map toggles */}
        <div className="absolute right-3 top-16 z-20 flex flex-col gap-2">
          <button
            onClick={() => setSatellite((v) => !v)}
            className={`h-10 w-10 rounded-2xl flex items-center justify-center backdrop-blur-md border shadow-lg transition-colors ${satellite ? "bg-gradient-primary text-primary-foreground border-transparent shadow-primary" : "bg-card/95 text-foreground border-border/60 hover:bg-accent"}`}
            aria-label="Toggle satellite"
          >
            <Layers className="h-4 w-4" />
          </button>
          <button
            onClick={() => setTraffic((v) => !v)}
            className={`h-10 w-10 rounded-2xl flex items-center justify-center backdrop-blur-md border shadow-lg transition-colors ${traffic ? "bg-gradient-primary text-primary-foreground border-transparent shadow-primary" : "bg-card/95 text-foreground border-border/60 hover:bg-accent"}`}
            aria-label="Toggle traffic"
          >
            <Car className="h-4 w-4" />
          </button>
        </div>

        {/* Loading skeleton overlay (bottom) */}
        {loading && (
          <div className="absolute bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-md">
            <div className="rounded-3xl bg-card border border-border/60 shadow-xl p-5 animate-pulse">
              <div className="flex gap-4">
                <div className="h-16 w-16 rounded-2xl bg-muted" />
                <div className="flex-1 space-y-2.5 py-1">
                  <div className="h-4 bg-muted rounded-lg w-2/3" />
                  <div className="h-3 bg-muted rounded-lg w-1/2" />
                  <div className="h-3 bg-muted rounded-lg w-1/3" />
                </div>
              </div>
              <div className="h-11 bg-muted rounded-xl mt-4" />
            </div>
          </div>
        )}

        {/* Empty state */}
        {!loading && visible.length === 0 && !selected && (
          <div className="absolute bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-md">
            <div className="rounded-3xl bg-card/95 backdrop-blur-md border border-border/60 shadow-xl p-6 text-center">
              <div className="h-14 w-14 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-3">
                <SearchIcon className="h-6 w-6 text-accent-foreground" />
              </div>
              <h3 className="font-display font-semibold text-base mb-1">No parking in view</h3>
              <p className="text-xs text-muted-foreground">Pan the map or clear filters to discover nearby spots.</p>
              {activeFilters.size > 0 && (
                <Button size="sm" variant="outline" className="mt-3 rounded-full" onClick={() => setActiveFilters(new Set())}>
                  Clear filters
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Bottom sheet */}
        {!user && (
          <div className="absolute bottom-20 md:bottom-4 left-1/2 z-30 w-[94%] max-w-md -translate-x-1/2 rounded-3xl border border-border bg-card p-5 text-center shadow-2xl">
            <p className="font-display text-lg font-bold">Parking places show after you sign up</p>
            <p className="mt-1 text-sm text-muted-foreground">It's free and takes under a minute.</p>
            <div className="mt-3 flex justify-center gap-2">
              <Button className="h-10 rounded-xl px-5" onClick={() => navigate("/signup")}>Sign up free</Button>
              <Button variant="outline" className="h-10 rounded-xl px-5" onClick={() => navigate("/login")}>Log in</Button>
            </div>
          </div>
        )}

        {selectedPlace && !selected && (
          <div className="absolute bottom-20 md:bottom-4 left-1/2 z-30 w-[94%] max-w-md -translate-x-1/2">
            <div className="relative rounded-3xl bg-card p-2 shadow-2xl">
              <button onClick={() => setSelectedPlace(null)} className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-accent/80 hover:bg-accent" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
              <PublicPlaceCard place={selectedPlace} />
            </div>
          </div>
        )}

        <AnimatePresence>
          {selected && (
            <motion.div
              key={selected.id}
              initial={{ y: "110%" }}
              animate={{ y: 0 }}
              exit={{ y: "110%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="absolute bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-md"
            >
              <div className="rounded-3xl bg-card border border-border/60 shadow-2xl overflow-hidden">
                <div className="flex justify-center pt-2.5">
                  <span className="h-1.5 w-10 rounded-full bg-muted" />
                </div>
                <button onClick={() => setSelected(null)} className="absolute right-3 top-3 h-8 w-8 rounded-full bg-accent/80 flex items-center justify-center hover:bg-accent transition-colors" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>

                <div className="p-4 pt-3">
                  <div className="flex gap-3.5">
                    <div className="h-[68px] w-[68px] rounded-2xl flex-shrink-0 overflow-hidden bg-muted">
                      <img src={parkingImage(selected.images, selected.car_capacity, selected.bike_capacity)} alt={selected.name} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-base leading-tight truncate">{tidyText(selected.name)}</h3>
                        {user && (
                          <div className="text-right flex-shrink-0">
                            <span className="font-bold text-base text-primary">{priceLabel(selected)}</span>
                            <span className="block text-[10px] text-muted-foreground -mt-0.5">{monthlyOnly ? "for 30 days" : "/hr"}</span>
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        <MapPin className="inline h-3 w-3 mr-0.5 -mt-px" />{tidyText(selected.address)}
                      </p>
                      <div className="flex items-center gap-2.5 mt-1.5 text-xs">
                        {selected.rating != null ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {selected.rating.toFixed(1)}
                            <span className="text-muted-foreground font-normal">({selected.review_count})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                            <Star className="h-3.5 w-3.5 text-muted-foreground/40" />
                            No ratings yet
                          </span>
                        )}
                        {selected.distance != null && (
                          <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                            <Navigation className="h-3 w-3" />
                            {selected.distance < 1 ? `${Math.round(selected.distance * 1000)} m` : `${selected.distance.toFixed(1)} km`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Meta row */}
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    {user && (
                      selected.available_slots > 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {selected.available_slots}/{selected.total_slots} free
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-destructive/10 text-destructive uppercase tracking-wide">Full</span>
                      )
                    )}
                    {selected.is_covered && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-accent text-accent-foreground"><Shield className="h-3 w-3" />Covered</span>
                    )}
                    {selected.has_ev_charging && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-accent text-accent-foreground"><Zap className="h-3 w-3" />EV</span>
                    )}
                    {!selected.is_covered && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-accent text-accent-foreground">Open</span>
                    )}
                    {user && fmtTime(selected.operating_hours_start) && fmtTime(selected.operating_hours_end) && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-accent text-accent-foreground">
                        <Clock className="h-3 w-3" />{fmtTime(selected.operating_hours_start)}–{fmtTime(selected.operating_hours_end)}
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2.5 mt-4">
                    <Button
                      className="flex-1 h-11 rounded-xl font-semibold bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity"
                      onClick={() => navigate(user ? `/parking/${selected.id}?book=1` : "/login")}
                    >
                      Book Now
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="flex-1 h-11 rounded-xl font-semibold"
                    >
                      <Link to={`/parking/${selected.id}`}>View Details</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <BottomNav />
    </div>
  );
};

/**
 * The full map is for people who are logged in. Visitors get the locked map:
 * one number per city, no pins, and Google Maps is not loaded for them.
 */
const MapExplore = () => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-background" />;
  if (user) return <FullMap />;
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 p-5 pb-24 md:pb-8">
        <div className="mx-auto max-w-xl">
          <h1 className="font-display text-2xl font-bold">Parking on the map</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign up free to see every place on the map, with names, prices and directions.
          </p>
          <LockedMap className="mt-4" />
        </div>
      </main>
      <BottomNav />
    </div>
  );
};

export default MapExplore;
