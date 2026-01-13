import { MapPin } from "lucide-react";

interface Location {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

interface SimpleMapProps {
  locations: Location[];
  height?: string;
  onLocationClick?: (id: string) => void;
}

const SimpleMap = ({ locations, height = "400px", onLocationClick }: SimpleMapProps) => {
  // Calculate center from all locations
  const center = locations.length > 0
    ? {
        lat: locations.reduce((sum, loc) => sum + loc.latitude, 0) / locations.length,
        lng: locations.reduce((sum, loc) => sum + loc.longitude, 0) / locations.length,
      }
    : { lat: 20.5937, lng: 78.9629 }; // India center

  // OpenStreetMap embed URL
  const getMapUrl = () => {
    const zoom = locations.length === 1 ? 15 : locations.length > 0 ? 10 : 5;
    const markers = locations
      .slice(0, 10) // Limit markers for URL length
      .map((loc) => `${loc.latitude},${loc.longitude}`)
      .join("|");
    
    return `https://www.openstreetmap.org/export/embed.html?bbox=${center.lng - 0.5}%2C${center.lat - 0.5}%2C${center.lng + 0.5}%2C${center.lat + 0.5}&layer=mapnik&marker=${center.lat}%2C${center.lng}`;
  };

  if (locations.length === 0) {
    return (
      <div 
        className="flex items-center justify-center bg-muted/30 rounded-lg border"
        style={{ height }}
      >
        <div className="text-center p-8">
          <MapPin className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
          <p className="text-muted-foreground">No locations to display</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-lg overflow-hidden border" style={{ height }}>
      <iframe
        title="Parking Locations Map"
        width="100%"
        height="100%"
        frameBorder="0"
        scrolling="no"
        src={getMapUrl()}
        className="absolute inset-0"
      />
      
      {/* Overlay with location list */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-background/95 to-transparent p-4">
        <div className="flex flex-wrap gap-2 max-h-20 overflow-auto">
          {locations.slice(0, 5).map((loc) => (
            <button
              key={loc.id}
              onClick={() => onLocationClick?.(loc.id)}
              className="inline-flex items-center gap-1.5 bg-background border rounded-full px-3 py-1 text-xs font-medium hover:bg-muted transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-primary" />
              {loc.name}
            </button>
          ))}
          {locations.length > 5 && (
            <span className="inline-flex items-center text-xs text-muted-foreground px-2">
              +{locations.length - 5} more
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default SimpleMap;
