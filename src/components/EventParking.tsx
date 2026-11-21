import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CalendarDays, ChevronDown, Navigation, BadgeCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  type EventParking, dateRange, eventPlaceUrl, eventState, shortDay, useEventParking, useEventTeaser,
} from "@/lib/eventParking";

const placeCount = (e: EventParking) => e.groups.reduce((n, g) => n + g.places.length, 0);

/** One event that is on now, or starts within two days. Places open on a tap. */
const LiveCard = ({ event: e }: { event: EventParking }) => {
  const [open, setOpen] = useState(false);
  const soon = eventState(e) === "soon";
  return (
    <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-50 p-4 dark:bg-amber-950/20">
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">
        <CalendarDays className="h-3 w-3" /> Event parking
      </span>
      <h3 className="mt-1.5 text-base font-semibold leading-snug text-foreground">{e.title}</h3>
      {e.verified_by_founder && e.verified_partner_name && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
          <BadgeCheck className="h-3.5 w-3.5" /> Verified by TheParkingSpace · {e.verified_partner_name}
        </span>
      )}
      <p className="mt-0.5 text-sm text-foreground">
        {soon ? `Starts on ${shortDay(e.starts_on)}. ` : ""}Parking for {dateRange(e)} · {e.area ? `${e.area}, ` : ""}{e.city}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        {e.vehicle_types?.includes("car") && <span className="rounded-full bg-muted px-2 py-1">Car parking</span>}
        {e.vehicle_types?.includes("bike") && <span className="rounded-full bg-muted px-2 py-1">Bike parking</span>}
      </div>
      {e.parking_sites?.length ? <div className="mt-3 space-y-2">{e.parking_sites.map((site, i) => <div key={`${site.name}-${i}`} className="rounded-xl border bg-background p-3"><p className="text-sm font-semibold">{site.name}</p>{site.address && <p className="mt-0.5 text-xs text-muted-foreground">{site.address}</p>}<p className="mt-1 text-xs">{site.capacity ? `Capacity: ${site.capacity.toLocaleString("en-IN")} vehicles · ` : ""}{(site.vehicle_types ?? []).map(v=>v==="bike"?"Bike":"Car").join(", ")}</p>{site.instructions && <p className="mt-1 text-xs text-muted-foreground">{site.instructions}</p>}{site.maps_link && <Button asChild size="sm" variant="outline" className="mt-2 h-8"><a href={site.maps_link} target="_blank" rel="noopener noreferrer"><Navigation className="mr-2 h-3.5 w-3.5"/>Open this parking map</a></Button>}</div>)}</div> : e.maps_link && <Button asChild size="sm" variant="outline" className="mt-3 h-9 rounded-lg">
        <a href={e.maps_link} target="_blank" rel="noopener noreferrer"><Navigation className="mr-2 h-4 w-4" />Open event location map</a>
      </Button>}

      <Button
        type="button"
        variant="outline"
        className="mt-3 h-11 w-full justify-between rounded-xl bg-background"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "Hide the parking places" : `See the ${placeCount(e)} parking place${placeCount(e) === 1 ? "" : "s"}`}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </Button>

      {open && (
        <div className="mt-3 space-y-4">
          {e.groups.map((g, i) => (
            <div key={`${g.from}-${i}`}>
              {g.from && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Coming from {g.from}</p>}
              <ul className="mt-1.5 space-y-2">
                {g.places.map((p) => (
                  <li key={p} className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-2">
                    <span className="min-w-0 text-sm font-medium leading-snug">{p}</span>
                    <Button asChild size="sm" variant="outline" className="h-9 shrink-0 rounded-lg text-xs">
                      <a href={eventPlaceUrl(p, e)} aria-label={`Directions to ${p}`}>
                        <Navigation className="mr-1 h-3.5 w-3.5" /> Directions
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {e.note && <p className="text-xs text-foreground">{e.note}</p>}
          <p className="text-xs text-muted-foreground">
            Availability is limited to the displayed dates. Follow signs and instructions at the location.
            Directions searches Google Maps by name, so check the place when you reach.
            {e.source ? ` Source: ${e.source}.` : ""}
          </p>
        </div>
      )}
    </div>
  );
};

/** An event that is over. Names only, no Directions, so nobody is sent there. */
const PastCard = ({ event: e }: { event: EventParking }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-4">
      <h3 className="text-sm font-semibold leading-snug text-foreground">{e.title}</h3>
      <p className="mt-1 text-sm font-medium text-foreground">
        This was available up to {shortDay(e.ends_on)} only. It is not available now.
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{dateRange(e)} · {e.area ? `${e.area}, ` : ""}{e.city}</p>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="mt-2 inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-muted-foreground underline underline-offset-4"
      >
        {open ? "Hide the places" : "Show where the parking was"}
      </button>
      {open && (
        <div className="mt-2 space-y-2 text-xs text-muted-foreground">
          {e.groups.map((g, i) => (
            <p key={`${g.from}-${i}`}>
              {g.from && <span className="font-semibold text-foreground">Coming from {g.from}: </span>}
              {g.places.join("; ")}
            </p>
          ))}
          {e.source && <p>Source: {e.source}.</p>}
        </div>
      )}
    </div>
  );
};

interface Props {
  /** live = on now or starting within two days · past = over, shown for 30 days */
  mode: "live" | "past";
  /** Only events in this city (a city name). Leave out for every city. */
  city?: string | null;
  /** home = its own section on the home screen · list = cards inside a list */
  layout?: "home" | "list";
}

/** Event parking for people who are logged in. Shows nothing when there is none. */
export const EventParkingSection = ({ mode, city, layout = "list" }: Props) => {
  const { user } = useAuth();
  const { events } = useEventParking(!!user);
  const shown = events
    .filter((e) => !e.is_hidden && (e.parking_sites?.length || e.groups.length > 0))
    .filter((e) => !city || e.city.toLowerCase() === city.toLowerCase())
    .filter((e) => {
      const s = eventState(e);
      return mode === "live" ? s === "live" || s === "soon" : s === "past";
    })
    // live: the one starting first on top · past: the latest one on top
    .sort((a, b) => (mode === "live" ? a.starts_on.localeCompare(b.starts_on) : b.ends_on.localeCompare(a.ends_on)));
  if (!user || shown.length === 0) return null;

  const cards = shown.map((e) => (mode === "live" ? <LiveCard key={e.id} event={e} /> : <PastCard key={e.id} event={e} />));
  if (layout === "list") return <div className="space-y-3">{cards}</div>;

  const headingId = `event-parking-${mode}`;
  return (
    <section className="container pb-10" aria-labelledby={headingId}>
      <h2 id={headingId} className="font-display text-xl font-bold mb-3">
        {mode === "live" ? "Event parking" : "Past event parking"}
      </h2>
      <div className="grid gap-3 md:grid-cols-2">{cards}</div>
    </section>
  );
};

/** For visitors: that event parking is on, without saying where. */
export const EventParkingTeaser = () => {
  const { user } = useAuth();
  const events = useEventTeaser(!user);
  if (user || events.length === 0) return null;
  return (
    <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-50 p-4 text-left dark:bg-amber-950/20">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">Event parking on now</p>
      <ul className="mt-1 space-y-0.5">
        {events.map((e) => (
          <li key={`${e.title}-${e.starts_on}`} className="text-sm font-semibold text-foreground">
            {e.title} <span className="font-normal text-muted-foreground">· {dateRange(e)} · {e.city}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted-foreground">
        <Link to="/signup" className="font-semibold text-primary underline underline-offset-4">Sign up free</Link> to see where the parking is.
      </p>
    </div>
  );
};

export default EventParkingSection;
