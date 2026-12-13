import { Button } from "@/components/ui/button";
import { Car, Bike, Navigation, MapPin, Info } from "lucide-react";
import { PublicPlace, KIND_LABEL, kindNote, NOT_CONFIRMED, YesNo, directionsUrl } from "@/lib/publicPlaces";

const tone: Record<YesNo, string> = {
  yes: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  no: "bg-muted text-muted-foreground",
  unknown: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
};
const word: Record<YesNo, string> = { yes: "Yes", no: "No", unknown: "Not confirmed" };

const Chip = ({ icon: Icon, label, value }: { icon: typeof Car; label: string; value: YesNo }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${tone[value]}`}>
    <Icon className="h-3.5 w-3.5" /> {label}: {word[value]}
  </span>
);

/** A public parking place: information and Directions only. It can't be booked. */
export const PublicPlaceCard = ({ place, compact = false }: { place: PublicPlace; compact?: boolean }) => {
  const both = place.car === "yes" && place.bike === "yes";
  const bikeOnly = place.bike === "yes" && place.car !== "yes";
  const imagePosition = both ? "right center" : bikeOnly ? "center center" : "left center";
  const imageLabel = both ? "Car and bike parking" : bikeOnly ? "Bike parking" : "Car parking";

  return (
    <div
      className={`rounded-2xl border border-dashed p-4 ${
        place.confirmed ? "border-sky-400/60 bg-sky-50/60 dark:bg-sky-950/20" : "border-border bg-muted/40"
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          role="img"
          aria-label={imageLabel}
          className="h-20 w-24 flex-shrink-0 rounded-xl bg-contain bg-no-repeat"
          style={{
            backgroundImage: "url('/images/public-parking-vehicle-sprite.webp')",
            backgroundSize: "300% 100%",
            backgroundPosition: imagePosition,
          }}
        />
        <div className="min-w-0 flex-1">
          <span className="inline-block rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Public parking · {KIND_LABEL[place.kind]}
          </span>
          <h3 className="mt-1.5 text-sm font-semibold leading-snug text-foreground">{place.name}</h3>
          {place.where_text && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              <MapPin className="mr-0.5 inline h-3 w-3 -mt-px" />
              {place.where_text}
            </p>
          )}
        </div>
        {place.distance != null && (
          <span className="flex-shrink-0 text-xs font-medium text-muted-foreground">
            {place.distance < 1 ? `${Math.round(place.distance * 1000)} m` : `${place.distance.toFixed(1)} km`}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <Chip icon={Car} label="Car" value={place.car} />
        <Chip icon={Bike} label="Bike" value={place.bike} />
      </div>

      {!place.confirmed && (
        <p className="mt-2.5 flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-200">
          <Info className="mt-px h-3.5 w-3.5 flex-shrink-0" /> {NOT_CONFIRMED}
        </p>
      )}
      {place.note && <p className="mt-2 text-xs text-foreground">{place.note}</p>}
      {!compact && <p className="mt-2 text-xs text-muted-foreground">{kindNote(place.kind)}</p>}

      <Button asChild size="sm" variant="outline" className="mt-3 h-10 w-full rounded-xl text-xs">
        <a href={directionsUrl(place)}>
          <Navigation className="mr-1.5 h-3.5 w-3.5" /> Directions
        </a>
      </Button>
      <p className="mt-2 text-center text-xs font-medium text-sky-700 dark:text-sky-300">Information and directions only · Charges may apply · Pay the parking operator directly · Not bookable on TheParkingSpace.</p>
    </div>
  );
};

export default PublicPlaceCard;
