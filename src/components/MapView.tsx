import { useState, useCallback, useEffect, memo } from "react";
import { GoogleMap, useJsApiLoader, Marker, InfoWindow } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "@/lib/mapLibraries";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, Navigation, Loader2, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { PublicPlace, hasPin, KIND_LABEL, NOT_CONFIRMED, directionsUrl, yesNoText } from "@/lib/publicPlaces";
interface ParkingSpace {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  hourly_rate: number;
  available_slots: number;
  total_slots: number;
  is_covered: boolean;
  has_cctv: boolean;
  has_ev_charging: boolean;
  parking_type?: string;
  monthly_enabled?: boolean | null;
  monthly_price?: number | null;
  monthly_car_price?: number | null;
  monthly_bike_price?: number | null;
}

interface MapViewProps {
  parkingSpaces: ParkingSpace[];
  selectedSpaceId?: string | null;
  onMarkerClick?: (spaceId: string) => void;
  center?: { lat: number; lng: number };
  /** Hourly booking is off: show the price for 30 days. */
  monthlyOnly?: boolean;
  /** Public parking places (information only), drawn as blue dots. */
  publicPlaces?: PublicPlace[];
  /** Ask the browser for the person's location when the map opens (default yes). */
  askLocation?: boolean;
  /** Coordinates to reverse-geocode for the home map's location label. */
  geocodeLocation?: { lat: number; lng: number };
  /** Receives the city/state resolved from the supplied GPS coordinates. */
  onLocationLabelChange?: (place: { city: string; state: string } | null) => void;
}

const containerStyle = {
  width: "100%",
  height: "100%",
};

// Default center (Hyderabad, India)
const defaultCenter = {
  lat: 17.385,
  lng: 78.4867,
};

const MapView = ({ parkingSpaces, selectedSpaceId, onMarkerClick, center, monthlyOnly, publicPlaces = [], askLocation = true, geocodeLocation, onLocationLabelChange }: MapViewProps) => {
  const [selectedPlace, setSelectedPlace] = useState<PublicPlace | null>(null);
  const { user } = useAuth();
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<ParkingSpace | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  const mapCenter = center || userLocation || defaultCenter;

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: apiKey || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  // Get user location
  useEffect(() => {
    if (askLocation && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        () => {
          // Permission denied or error - use default center
        }
      );
    }
  }, []);

  // Resolve the map's real viewport centre, not just its initial React prop.
  // The map can move independently when a marker is selected or the user pans it.
  useEffect(() => {
    if (!map || !onLocationLabelChange) return;

    let active = true;
    let latestRequest = 0;
    const geocoder = new google.maps.Geocoder();

    const updateLocationLabel = () => {
      const center = map.getCenter()?.toJSON();
      if (!center) return;

      const requestId = ++latestRequest;
      geocoder.geocode({ location: center }, (results, status) => {
        if (!active || requestId !== latestRequest) return;
        if (status !== "OK" || !results?.length) {
          onLocationLabelChange(null);
          return;
        }

        const components = results[0].address_components;
        const find = (type: string) => components.find((part) => part.types.includes(type))?.long_name;
        const city = find("locality") || find("postal_town") || find("administrative_area_level_2");
        const state = find("administrative_area_level_1");
        onLocationLabelChange(city && state ? { city, state } : null);
      });
    };

    updateLocationLabel();
    const listener = map.addListener("idle", updateLocationLabel);

    return () => {
      active = false;
      listener.remove();
    };
  }, [map, onLocationLabelChange]);

  // Update selected marker when selectedSpaceId changes
  useEffect(() => {
    if (selectedSpaceId) {
      const space = parkingSpaces.find((s) => s.id === selectedSpaceId);
      if (space) {
        setSelectedMarker(space);
        if (map) {
          map.panTo({ lat: space.latitude, lng: space.longitude });
        }
      }
    }
  }, [selectedSpaceId, parkingSpaces, map]);

  // The desktop search layout can resize the map after Google Maps has
  // initialized. Notify the Maps canvas so tiles and markers redraw at the
  // new dimensions instead of leaving blank/placeholder tiles.
  useEffect(() => {
    if (!map) return;
    const mapElement = map.getDiv();
    const resizeMap = () => {
      google.maps.event.trigger(map, "resize");
      map.setCenter(mapCenter);
    };
    resizeMap();
    const observer = new ResizeObserver(resizeMap);
    observer.observe(mapElement);
    if (mapElement.parentElement) observer.observe(mapElement.parentElement);
    return () => observer.disconnect();
  }, [map, mapCenter.lat, mapCenter.lng]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
  }, []);

  const handleMarkerClick = (space: ParkingSpace) => {
    setSelectedMarker(space);
    onMarkerClick?.(space.id);
  };

  const getMarkerIcon = (space: ParkingSpace) => {
    const isAvailable = space.available_slots > 0;
    const color = isAvailable ? "#16A34A" : "#DC2626"; // success or destructive
    
    return {
      path: google.maps.SymbolPath.CIRCLE,
      fillColor: color,
      fillOpacity: 1,
      strokeColor: "#ffffff",
      strokeWeight: 2,
      scale: 10,
    };
  };


  if (!apiKey) {
    return (
      <div className="h-full flex items-center justify-center bg-muted/50">
        <div className="text-center p-8">
          <MapPin className="h-16 w-16 mx-auto mb-4 text-primary opacity-50" />
          <h3 className="font-semibold mb-2">Map Not Available</h3>
          <p className="text-muted-foreground text-sm max-w-xs">
            Google Maps API key not configured. Please add your API key to enable the map.
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="h-full flex items-center justify-center bg-muted/50">
        <div className="text-center p-8">
          <MapPin className="h-16 w-16 mx-auto mb-4 text-destructive opacity-50" />
          <h3 className="font-semibold mb-2">Map Failed to Load</h3>
          <p className="text-muted-foreground text-sm max-w-xs">
            There was an error loading Google Maps. Please check your API key and try again.
          </p>
        </div>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="h-full flex items-center justify-center bg-muted/50">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading map...</p>
        </div>
      </div>
    );
  }

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      center={mapCenter}
      zoom={13}
      onLoad={onLoad}
      onUnmount={onUnmount}
      options={{
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
        styles: [
          {
            featureType: "poi",
            elementType: "labels",
            stylers: [{ visibility: "off" }],
          },
        ],
      }}
    >
      {/* User location marker */}
      {userLocation && (
        <Marker
          position={userLocation}
          icon={{
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: "#2563EB",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 3,
            scale: 8,
          }}
          title="Your Location"
        />
      )}

      {/* Parking space markers */}
      {parkingSpaces.map((space) => (
        <Marker
          key={space.id}
          position={{ lat: space.latitude, lng: space.longitude }}
          icon={getMarkerIcon(space)}
          onClick={() => handleMarkerClick(space)}
          animation={
            selectedMarker?.id === space.id
              ? google.maps.Animation.BOUNCE
              : undefined
          }
        />
      ))}

      {/* Public parking places: blue dots, lighter when not confirmed */}
      {publicPlaces.filter(hasPin).map((pl) => (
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
            scale: 7,
          }}
          onClick={() => { setSelectedMarker(null); setSelectedPlace(pl); }}
        />
      ))}
      {selectedPlace && hasPin(selectedPlace) && (
        <InfoWindow position={{ lat: selectedPlace.latitude, lng: selectedPlace.longitude }} onCloseClick={() => setSelectedPlace(null)}>
          <div className="min-w-[200px] max-w-[240px] p-1 text-foreground">
            <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">{KIND_LABEL[selectedPlace.kind]} · public parking</p>
            <p className="mt-0.5 text-sm font-semibold">{selectedPlace.name}</p>
            {selectedPlace.where_text && <p className="text-xs text-muted-foreground">{selectedPlace.where_text}</p>}
            <p className="mt-1 text-xs">Car: {yesNoText(selectedPlace.car)} · Bike: {yesNoText(selectedPlace.bike)}</p>
            {!selectedPlace.confirmed && <p className="mt-1 text-xs text-amber-700">{NOT_CONFIRMED}</p>}
            <a href={directionsUrl(selectedPlace)} className="mt-2 inline-block text-xs font-semibold text-primary underline">
              Directions
            </a>
          </div>
        </InfoWindow>
      )}

      {/* Info window for selected marker */}
      {selectedMarker && (
        <InfoWindow
          position={{
            lat: selectedMarker.latitude,
            lng: selectedMarker.longitude,
          }}
          onCloseClick={() => setSelectedMarker(null)}
        >
          <Card className="border-0 shadow-none min-w-[200px]">
            <CardContent className="p-3">
              <h3 className="font-semibold text-foreground mb-1">
                {selectedMarker.name}
              </h3>
              <p className="text-xs text-muted-foreground mb-2">
                {selectedMarker.address}
              </p>
              
              {/* Show pricing only to authenticated users */}
              {user ? (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1">
                      <span
                        className={`inline-flex h-2 w-2 rounded-full ${
                          selectedMarker.available_slots > 0
                            ? "bg-success"
                            : "bg-destructive"
                        }`}
                      />
                      <span className="text-xs">
                        {selectedMarker.available_slots}/{selectedMarker.total_slots}
                      </span>
                    </div>
                    <span className="font-bold text-primary text-sm">
                      {monthlyOnly
                        ? [Number(selectedMarker.monthly_car_price) > 0 ? `Car ₹${Number(selectedMarker.monthly_car_price).toLocaleString("en-IN")}` : "", Number(selectedMarker.monthly_bike_price) > 0 ? `Bike ₹${Number(selectedMarker.monthly_bike_price).toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ") + " for 30 days"
                        : `₹${selectedMarker.hourly_rate}/hr`}
                    </span>
                  </div>
                  <div className="flex gap-1 mb-2">
                    {selectedMarker.is_covered && (
                      <Badge variant="secondary" className="text-xs py-0">
                        Covered
                      </Badge>
                    )}
                    {!monthlyOnly && selectedMarker.parking_type && (
                      <Badge variant="outline" className="text-xs py-0 capitalize">
                        {selectedMarker.parking_type}
                      </Badge>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="flex-1" asChild>
                      <Link to={`/parking/${selectedMarker.id}`}>View Details</Link>
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => {
                        const url = `https://www.google.com/maps/dir/?api=1&destination=${selectedMarker.latitude},${selectedMarker.longitude}`;
                        window.location.assign(url);
                      }}
                    >
                      <Navigation className="h-4 w-4" />
                    </Button>
                  </div>
                </>
              ) : (
                <div className="text-center py-2">
                  <Lock className="h-4 w-4 mx-auto mb-1 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground mb-2">Login to view details</p>
                  <Button size="sm" className="w-full" asChild>
                    <Link to="/login">Login</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export default MapView;
