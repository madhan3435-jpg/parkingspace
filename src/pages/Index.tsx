import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePublicPlaces, hasPin, KIND_LABEL, directionsUrl, yesNoText, PublicPlace } from "@/lib/publicPlaces";
import { tidyText } from "@/lib/utils";
import { DemandAreasHome } from "@/components/DemandAreas";
import { CityCards } from "@/components/CityCounts";
import { EarnCard } from "@/components/home/EarnCard";
import { EventParkingSection } from "@/components/EventParking";
import MapView from "@/components/MapView";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { useAuth } from "@/contexts/AuthContext";
import { firstName, timeGreeting } from "@/lib/greeting";
import { Search, MapPin, Banknote, KeyRound, BadgeIndianRupee, CalendarCheck, Wallet, Navigation, LocateFixed, Landmark } from "lucide-react";

// Promises we can keep today (real numbers will replace these later)
const promises = [
  { icon: Banknote, label: "Pay at the location" },
  { icon: KeyRound, label: "Code on day one" },
  { icon: BadgeIndianRupee, label: "Free to list" },
];

// How it works: a real sequence, so the steps are numbered
const steps = [
  { icon: Search, title: "Find a space", desc: "Search near your home or office and ask for a monthly pass. The Space Provider accepts it." },
  { icon: KeyRound, title: "Show your code", desc: "On the first day, show the 4-digit code from My Bookings. Your 30 days start then." },
  { icon: Wallet, title: "Pay and park", desc: "Pay the Space Provider for the 30 days by cash or UPI. After that, come and go without a code." },
];

interface HomeSpace {
  id: string; name: string; address: string; latitude: number; longitude: number; monthly_price: number | null;
  monthly_car_price: number | null; monthly_bike_price: number | null;
  monthly_enabled: boolean; hourly_rate: number; available_slots: number; total_slots: number;
  is_covered: boolean; has_cctv: boolean; has_ev_charging: boolean;
}
type Nearest =
  | { type: "space"; space: HomeSpace; km: number | null }
  | { type: "place"; place: PublicPlace; km: number | null }
  | null;

const kmBetween = (a: { lat: number; lng: number }, lat: number, lng: number) => {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat - a.lat) * rad, dLon = (lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(lat * rad) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
const away = (km: number | null) => (km == null ? null : km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} m away` : `${km.toFixed(1)} km away`);
const stateLandmarks: Record<string, string> = {
  "Andhra Pradesh": "Tirumala Temple", "Arunachal Pradesh": "Tawang Monastery", "Assam": "Kamakhya Temple",
  "Bihar": "Mahabodhi Temple", "Chhattisgarh": "Chitrakote Falls", "Goa": "Basilica of Bom Jesus",
  "Gujarat": "Statue of Unity", "Haryana": "Brahma Sarovar", "Himachal Pradesh": "Kangra Fort",
  "Jharkhand": "Baidyanath Temple", "Karnataka": "Vidhana Soudha", "Kerala": "Chinese Fishing Nets",
  "Madhya Pradesh": "Sanchi Stupa", "Maharashtra": "Gateway of India", "Manipur": "Kangla Fort",
  "Meghalaya": "Living Root Bridges", "Mizoram": "Solomon's Temple", "Nagaland": "Kohima War Cemetery",
  "Odisha": "Konark Sun Temple", "Punjab": "Golden Temple", "Rajasthan": "Hawa Mahal",
  "Sikkim": "Rumtek Monastery", "Tamil Nadu": "Shore Temple", "Telangana": "Charminar",
  "Tripura": "Ujjayanta Palace", "Uttar Pradesh": "Taj Mahal", "Uttarakhand": "Kedarnath Temple",
  "West Bengal": "Howrah Bridge", "Andaman and Nicobar Islands": "Cellular Jail",
  "Chandigarh": "Capitol Complex", "Dadra and Nagar Haveli and Daman and Diu": "Diu Fort",
  "Delhi": "India Gate", "Jammu and Kashmir": "Dal Lake", "Ladakh": "Thiksey Monastery",
  "Lakshadweep": "Agatti Island", "Puducherry": "French Quarter"
};


/** The nearest real private space (or public parking) for the card on the home picture. */
const useNearest = (loggedIn: boolean) => {
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [asked, setAsked] = useState(false);

  const locate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setAsked(true),
      { timeout: 10000 },
    );
  };

  // Use the location straight away only when the person has already allowed it
  useEffect(() => {
    navigator.permissions?.query({ name: "geolocation" as PermissionName })
      .then((st) => { if (st.state === "granted") locate(); })
      .catch(() => undefined);
  }, []);

  const { data: spaces = [], isLoading } = useQuery({
    queryKey: ["home-spaces"],
    staleTime: 60_000,
    enabled: loggedIn,
    queryFn: async () => {
      const now = new Date().toISOString();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase.from("parking_spaces") as any)
        .select("id, name, address, latitude, longitude, monthly_price, monthly_car_price, monthly_bike_price, monthly_enabled, hourly_rate, available_slots, total_slots, is_covered, has_cctv, has_ev_charging")
        .eq("status", "approved").eq("is_available", true)
        .or(`closed_from.is.null,closed_from.gt."${now}",closed_until.lte."${now}"`)
        .order("created_at", { ascending: false })
        .limit(300);
      return ((data ?? []) as HomeSpace[]).filter(s => Number(s.monthly_car_price) > 0 || Number(s.monthly_bike_price) > 0);
    },
  });
  const { places } = usePublicPlaces(true);

  const nearest = useMemo<Nearest>(() => {
    const pinned = spaces.filter((sp) => sp.latitude && sp.longitude);
    if (!loc) return spaces[0] ? { type: "space", space: spaces[0], km: null } : null;
    const bySpace = pinned.map((space) => ({ space, km: kmBetween(loc, space.latitude, space.longitude) })).sort((a, b) => a.km - b.km)[0];
    const byPlace = places.filter((pl) => !pl.is_hidden && pl.confirmed).filter(hasPin)
      .map((place) => ({ place, km: kmBetween(loc, place.latitude, place.longitude) })).sort((a, b) => a.km - b.km)[0];
    // A private space within 15 km comes first; otherwise the nearest public parking
    if (bySpace && bySpace.km <= 15) return { type: "space", ...bySpace };
    if (byPlace) return { type: "place", ...byPlace };
    return bySpace ? { type: "space", ...bySpace } : null;
  }, [spaces, places, loc]);

  return { nearest, loading: isLoading, hasLocation: !!loc, asked, locate, loc, spaces, places };
};

const Index = () => {
  const { user, profileName } = useAuth();
  const navigate = useNavigate();
  const [where, setWhere] = useState("");
  const { data: cityDirectory = [] } = useQuery({
    queryKey: ["home-city-directory"],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("cities").select("name,state").eq("is_active", true).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const matchedCity = useMemo(() => {
    const query = where.trim().toLocaleLowerCase();
    if (!query) return cityDirectory.find((city) => city.name.toLowerCase() === "hyderabad") ?? null;
    const cityQuery = query.split(",")[0].trim();
    return cityDirectory.find((city) => city.name.toLowerCase() === cityQuery)
      ?? cityDirectory.find((city) => city.name.toLowerCase().startsWith(cityQuery))
      ?? null;
  }, [cityDirectory, where]);
  const heroState = matchedCity?.state ?? "Telangana";
  const heroLandmark = stateLandmarks[heroState] ?? "Local landmark";
  const { data: landmarkImage } = useQuery({
    queryKey: ["home-state-landmark", heroLandmark],
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({
        action: "query", generator: "search", gsrsearch: heroLandmark,
        gsrnamespace: "6", gsrlimit: "5", prop: "imageinfo", iiprop: "url",
        iiurlwidth: "1200", format: "json", origin: "*",
      });
      const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
      if (!response.ok) throw new Error("Landmark image unavailable");
      const result = await response.json();
      const pages = Object.values(result?.query?.pages ?? {}) as Array<{ imageinfo?: Array<{ thumburl?: string; url?: string }> }>;
      return pages.find((page) => page.imageinfo?.[0]?.thumburl || page.imageinfo?.[0]?.url)?.imageinfo?.[0]?.thumburl
        ?? pages.find((page) => page.imageinfo?.[0]?.url)?.imageinfo?.[0]?.url
        ?? null;
    },
  });
  const name = firstName(profileName, user?.email);
  const { nearest, loading: nearestLoading, hasLocation, asked, locate, loc, spaces, places } = useNearest(!!user);
  // The home map centres on the person, or on the nearest thing we can show
  const mapCenter = loc
    ?? (nearest?.type === "space" && nearest.space.latitude ? { lat: nearest.space.latitude, lng: nearest.space.longitude } : undefined);

  const goSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = where.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <MainLayout>
      {/* ── Split hero ── */}
      {/* ── Location-aware home hero ── */}
      <section className="relative isolate overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-texture opacity-[0.28] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
        {landmarkImage && (
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[58%] overflow-hidden md:block">
            <img src={landmarkImage} alt="" aria-hidden="true" className="h-full w-full object-cover object-center opacity-[0.12] grayscale" />
            <div className="absolute inset-0 bg-gradient-to-r from-background via-background/75 to-background/35" />
          </div>
        )}
        <div className="pointer-events-none absolute right-[-3rem] top-8 hidden h-64 w-64 items-center justify-center rounded-full bg-primary/[0.04] text-primary/15 md:flex">
          <Landmark className="h-40 w-40" strokeWidth={0.7} />
        </div>
        <div className="container relative grid grid-cols-[1.12fr_0.88fr] items-center gap-3 py-6 sm:grid-cols-2 sm:gap-8 sm:py-12 lg:gap-8 lg:py-16">
          {/* Left — message */}
          <div className="min-w-0 max-w-xl space-y-4 sm:space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary animate-pulse-soft" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Public parking directions · Private monthly passes
            </div>

            {user && name && (
              <p className="text-lg font-semibold text-foreground -mb-3">
                {timeGreeting()}, {name} 👋
              </p>
            )}

            <h1 className="font-display text-[1.55rem] leading-[1.04] sm:text-5xl lg:text-[3.7rem] font-bold tracking-tight text-balance">
              Find, List &amp; Book
              <br />
              <span className="text-gradient-primary">Parking Spaces</span>
            </h1>

            <p className="text-xs leading-snug text-muted-foreground sm:max-w-md sm:text-lg sm:leading-relaxed">
              Public parking, private spaces and direct booking — all in one place.
            </p>

            {/* Search straight from the home page */}
            <form onSubmit={goSearch} role="search" className="flex items-center gap-2 max-w-2xl rounded-full border border-blue-100 bg-white p-1.5 pl-5 shadow-[0_8px_28px_rgba(30,64,175,0.10)] focus-within:border-primary transition-colors">
              <MapPin className="h-5 w-5 text-primary shrink-0" />
              <input
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                placeholder="Search parking, location or city"
                list="tps-home-city-suggestions"
                aria-label="Where are you going?"
                className="h-12 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500"
              />
              <Button type="submit" size="icon" aria-label="Search" className="h-12 w-14 shrink-0 rounded-full bg-primary text-white hover:bg-primary/90"><Search className="h-5 w-5" /></Button>
            </form>

            <div className="flex flex-col sm:flex-row gap-3 max-w-md">
              <Button
                size="lg"
                asChild
                className="h-14 w-full sm:flex-1 rounded-2xl text-base gap-2 bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity"
              >
                <Link to="/search">
                  <Search className="h-5 w-5" />
                  Find Parking
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="h-14 w-full sm:flex-1 rounded-2xl text-base gap-2 border-2 hover:bg-secondary"
              >
                <Link to="/owner/spaces/new">
                  <CalendarCheck className="h-5 w-5" />
                  Earn from your space
                </Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Organising an event? <Link to="/event-parking/register" className="font-semibold text-primary underline underline-offset-4">Register event parking</Link> for Founder verification.
            </p>

            <ul className="grid max-w-md grid-cols-3 gap-2 pt-1">
              {promises.map((p) => (
                <li key={p.label} className="flex flex-col items-center gap-1 text-center text-xs leading-tight text-muted-foreground">
                  <p.icon className="h-4 w-4 text-primary" />
                  {p.label}
                </li>
              ))}
            </ul>
          </div>

          {/* Screenshot-inspired parking illustration and live nearest-space card */}
          <div className="relative">
            <div className="relative flex min-h-[170px] items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blue-50 via-white to-sky-50 sm:min-h-[290px] sm:rounded-[2rem]">
              <svg viewBox="0 0 640 340" role="img" aria-label="Black car parked beneath a blue parking pin" className="h-full w-full max-h-[340px]">
                <defs>
                  <linearGradient id="home-car-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#39465a"/><stop offset="1" stopColor="#090f1b"/></linearGradient>
                  <linearGradient id="home-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#dbeafe"/><stop offset="1" stopColor="#64748b"/></linearGradient>
                  <filter id="home-car-shadow" x="-20%" y="-30%" width="140%" height="180%"><feGaussianBlur stdDeviation="8"/></filter>
                </defs>
                <circle cx="490" cy="150" r="112" fill="#dbeafe" opacity=".55"/>
                <path d="M0 278h640v62H0z" fill="#e8f1ff"/>
                <path d="M35 278h570" stroke="#c5d7f3" strokeWidth="3" strokeDasharray="14 12"/>
                <g opacity=".65" fill="#cbdcf5"><path d="M50 278V140h58v138zM118 278V104h45v174zM175 278V165h48v113zM530 278V130h54v148zM592 278V176h34v102z"/></g>
                <path d="M400 36c0-38 30-68 68-68s68 30 68 68c0 54-68 127-68 127S400 90 400 36z" fill="#0755e9"/>
                <circle cx="468" cy="36" r="34" fill="#fff"/>
                <text x="468" y="49" textAnchor="middle" fontSize="43" fontWeight="800" fill="#0755e9">P</text>
                <ellipse cx="300" cy="285" rx="225" ry="20" fill="#64748b" opacity=".2" filter="url(#home-car-shadow)"/>
                <g transform="translate(48 115)">
                  <path d="M36 116l25-61c8-20 25-32 48-35l168-4c25 0 42 10 58 29l38 48 44 13c15 4 24 16 24 31v29H20v-27c0-12 5-19 16-23z" fill="url(#home-car-body)" stroke="#111827" strokeWidth="5"/>
                  <path d="M111 34l158-2c17 0 29 8 40 21l25 34H83l17-39c3-8 5-12 11-14z" fill="url(#home-glass)" stroke="#111827" strokeWidth="5"/>
                  <path d="M188 34v53M86 91h258" stroke="#172033" strokeWidth="5"/>
                  <path d="M30 128h400" stroke="#64748b" strokeWidth="3" opacity=".7"/>
                  <rect x="20" y="119" width="28" height="12" rx="5" fill="#fef3c7"/><rect x="396" y="119" width="28" height="12" rx="5" fill="#fef3c7"/>
                  <circle cx="112" cy="164" r="31" fill="#101827" stroke="#64748b" strokeWidth="8"/><circle cx="112" cy="164" r="12" fill="#cbd5e1"/>
                  <circle cx="342" cy="164" r="31" fill="#101827" stroke="#64748b" strokeWidth="8"/><circle cx="342" cy="164" r="12" fill="#cbd5e1"/>
                  <path d="M66 108h320" stroke="#94a3b8" strokeWidth="3" opacity=".5"/>
                </g>
              </svg>
            </div>
            <div className="mt-2 rounded-xl border border-border bg-card p-2.5 shadow-sm sm:mt-4 sm:rounded-2xl sm:p-4">
              {nearestLoading ? (
                <div className="space-y-2 animate-pulse"><div className="h-4 w-2/3 rounded bg-muted" /><div className="h-3 w-1/2 rounded bg-muted" /></div>
              ) : nearest?.type === "space" ? (
                <Link to={`/parking/${nearest.space.id}`} className="block">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display font-semibold text-sm leading-snug line-clamp-1">{tidyText(nearest.space.name)}</p>
                    <span className="shrink-0 text-right text-xs font-bold text-primary">
                      {[Number(nearest.space.monthly_car_price) > 0 ? `Car ₹${Number(nearest.space.monthly_car_price).toLocaleString("en-IN")}` : "", Number(nearest.space.monthly_bike_price) > 0 ? `Bike ₹${Number(nearest.space.monthly_bike_price).toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ")}
                      <span className="block text-[10px] font-normal text-muted-foreground">for 30 days</span>
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" /><span className="line-clamp-1">{away(nearest.km) ?? tidyText(nearest.space.address)}</span></p>
                  <div className="mt-2.5 flex items-center justify-between"><span className="text-xs text-muted-foreground">{hasLocation ? "Nearest private space" : "A private space"}</span><span className="text-xs font-semibold text-primary">Monthly pass ›</span></div>
                </Link>
              ) : nearest?.type === "place" ? (
                <a href={directionsUrl(nearest.place)} className="block">
                  <span className="inline-block rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">{KIND_LABEL[nearest.place.kind]} · public parking</span>
                  <p className="mt-1 font-display font-semibold text-sm leading-snug line-clamp-1">{nearest.place.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{away(nearest.km)} · Car: {yesNoText(nearest.place.car)} · Bike: {yesNoText(nearest.place.bike)}</p>
                  <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-primary"><Navigation className="h-3.5 w-3.5" /> Directions (not booked here)</p>
                </a>
              ) : (
                <div><p className="font-display font-semibold text-sm">No private spaces near you yet</p><p className="mt-0.5 text-xs text-muted-foreground">You can still see public parking with directions.</p><Link to="/search" className="mt-2 inline-block text-xs font-semibold text-primary">See public parking ›</Link></div>
              )}
              {!hasLocation && !nearestLoading && <button type="button" onClick={locate} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-border py-2 text-xs font-medium text-foreground"><LocateFixed className="h-3.5 w-3.5 text-primary" />{asked ? "Location is off. Allow it in your browser to see what's near you" : "Turn on location to see what's near you"}</button>}
            </div>
          </div>

        </div>
      </section>

      {/* ── Event parking on now (from police advisories). Nothing when there is none. ── */}
      <EventParkingSection mode="live" layout="home" />

      {/* ── Real counts for each city, and "coming soon" where passes are not open yet ── */}
      <CityCards />

      {/* ── Earn from an empty space (with the calculator), and what a monthly pass is ── */}
      {user && <EarnCard />}

      {/* ── Where people are looking (hidden until there is real data) ── */}
      <DemandAreasHome />

      {/* ── Event parking that is over: shown as "was available" for 30 days ── */}
      <EventParkingSection mode="past" layout="home" />

      {/* ── How it works ── */}
      <section className="container pb-32 md:pb-20" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="font-display text-2xl sm:text-3xl font-bold mb-5">How it works</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map((step, i) => (
            <li key={step.title} className="relative rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <h3 className="text-lg font-semibold">{step.title}</h3>
              </div>
              <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>
    </MainLayout>
  );
};

export default Index;
