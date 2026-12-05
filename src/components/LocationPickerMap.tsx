import { useState, useCallback, useEffect } from "react";
import { GoogleMap, useJsApiLoader, Marker, Autocomplete } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "@/lib/mapLibraries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Navigation, MapPin, Loader2, Search } from "lucide-react";

interface LocationPickerMapProps {
  onLocationSelect: (lat: number, lng: number, address: string) => void;
  initialLat?: number;
  initialLng?: number;
}

const mapContainerStyle = {
  width: "100%",
  height: "300px",
  borderRadius: "0.5rem",
};

const defaultCenter = {
  lat: 17.385044,
  lng: 78.486671, // Hyderabad
};

export const LocationPickerMap = ({
  onLocationSelect,
  initialLat,
  initialLng,
}: LocationPickerMapProps) => {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(initialLat && initialLng ? { lat: initialLat, lng: initialLng } : null);
  const [loading, setLoading] = useState(false);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: apiKey || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const onMapLoad = useCallback((loadedMap: google.maps.Map) => {
    setMap(loadedMap);
  }, []);

  const onMapUnmount = useCallback(() => {
    setMap(null);
  }, []);

  const updateSelectedLocation = useCallback(
    (lat: number, lng: number, knownAddress?: string) => {
      setSelectedLocation({ lat, lng });
      if (knownAddress) {
        onLocationSelect(lat, lng, knownAddress);
        return;
      }

      setLoading(true);
      const geocoder = new google.maps.Geocoder();
      geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        setLoading(false);
        const address = status === "OK" && results?.[0] ? results[0].formatted_address : "";
        onLocationSelect(lat, lng, address);
      });
    },
    [onLocationSelect]
  );

  const handleMapClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      updateSelectedLocation(e.latLng.lat(), e.latLng.lng());
    },
    [updateSelectedLocation]
  );

  const handlePlaceChanged = useCallback(() => {
    if (!autocomplete) return;
    const place = autocomplete.getPlace();
    const location = place.geometry?.location;
    if (!location) return;

    const lat = location.lat();
    const lng = location.lng();
    const address = place.formatted_address || place.name || "";
    setSelectedLocation({ lat, lng });
    map?.panTo({ lat, lng });
    map?.setZoom(17);
    onLocationSelect(lat, lng, address);
  }, [autocomplete, map, onLocationSelect]);

  const handleMarkerDragEnd = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      updateSelectedLocation(e.latLng.lat(), e.latLng.lng());
    },
    [updateSelectedLocation]
  );

  const handleUseCurrentLocation = () => {
    if (navigator.geolocation) {
      setLoading(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setSelectedLocation({ lat, lng });

          if (map) {
            map.panTo({ lat, lng });
            map.setZoom(17);
          }

          const geocoder = new google.maps.Geocoder();
          geocoder.geocode({ location: { lat, lng } }, (results, status) => {
            setLoading(false);
            const address = status === "OK" && results?.[0] ? results[0].formatted_address : "";
            onLocationSelect(lat, lng, address);
          });
        },
        (error) => {
          setLoading(false);
          console.error("Error getting location:", error);
          alert("Unable to get your location. Please select manually on the map.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  };

  useEffect(() => {
    if (map && initialLat && initialLng && !selectedLocation) {
      map.panTo({ lat: initialLat, lng: initialLng });
      map.setZoom(17);
    }
  }, [map, initialLat, initialLng, selectedLocation]);

  if (loadError) {
    return (
      <div className="h-[300px] bg-muted rounded-lg flex items-center justify-center">
        <p className="text-muted-foreground">Error loading map</p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="h-[300px] bg-muted rounded-lg flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Autocomplete
          onLoad={setAutocomplete}
          onPlaceChanged={handlePlaceChanged}
          options={{ componentRestrictions: { country: "in" } }}
        >
          <Input
            type="text"
            aria-label="Search Google Maps for a parking location"
            placeholder="Search area, street, building or landmark"
            className="pl-9"
          />
        </Autocomplete>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Search for a place, then adjust the pin to your parking entrance
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={handleUseCurrentLocation}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Navigation className="h-4 w-4 mr-2" />
          )}
          Current Location
        </Button>
      </div>

      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={selectedLocation || defaultCenter}
        zoom={selectedLocation ? 17 : 12}
        onLoad={onMapLoad}
        onUnmount={onMapUnmount}
        onClick={handleMapClick}
        options={{
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        }}
      >
        {selectedLocation && (
          <Marker
            position={selectedLocation}
            draggable
            onDragEnd={handleMarkerDragEnd}
            title="Drag to your exact parking entrance"
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              scale: 10,
              fillColor: "#2563EB",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 3,
            }}
          />
        )}
      </GoogleMap>

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <MapPin className="h-4 w-4" />
        <span>
          {selectedLocation
            ? "Location selected — drag the pin or tap the map to adjust it"
            : "Choose a location by searching, tapping the map or using your current location"}
        </span>
      </div>
    </div>
  );
};
