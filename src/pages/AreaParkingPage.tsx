import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

type ParkingListing = {
  id: string; name: string; address: string; description?: string | null;
  parking_type?: string | null; parking_category?: string | null;
  car_capacity?: number | null; bike_capacity?: number | null;
};
const AREA_CONFIG: Record<string, { name: string; description: string; search?: string }> = {
  gachibowli: { name: "Gachibowli", description: "Explore monthly parking options in Gachibowli, Hyderabad. Browse current parking listings and confirm monthly availability, price and access details with the space partner." },
  madhapur: { name: "Madhapur", description: "Find parking options in Madhapur, Hyderabad. Explore listed facilities for monthly parking and check current availability and terms with the space partner." },
  kukatpally: { name: "Kukatpally", description: "Explore parking spaces in Kukatpally, Hyderabad. Find a convenient monthly parking option and confirm availability and details with the space partner." },
  "hitech-city": { name: "Hitech City", search: "HITEC", description: "Explore monthly parking options in Hitech City, Hyderabad. Review current parking listings and check availability before making a parking request." },
  kondapur: { name: "Kondapur", description: "Find parking options in Kondapur, Hyderabad. Browse listed facilities and check monthly parking availability with the space partner." },
  "banjara-hills": { name: "Banjara Hills", description: "Explore parking spaces in Banjara Hills, Hyderabad. Find a monthly parking option and confirm the latest availability and facility details." },
};
const AreaParkingPage = () => {
  const { id = "" } = useParams();
  const config = AREA_CONFIG[id];
  const [spaces, setSpaces] = useState<ParkingListing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!config) return;
    document.title = `Monthly Parking in ${config.name}, Hyderabad | TheParkingSpace`;
    let description = document.querySelector('meta[name="description"]');
    if (!description) { description = document.createElement("meta"); description.setAttribute("name", "description"); document.head.appendChild(description); }
    description.setAttribute("content", config.description);
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement("link"); canonical.setAttribute("rel", "canonical"); document.head.appendChild(canonical); }
    canonical.setAttribute("href", `https://www.theparkingspace.in/parking/${id}/`);
    let active = true;
    (async () => {
      try {
        const { data } = await (supabase as any).rpc("get_public_parking_spaces", { _city_id: null, _search_query: config.search || config.name, _limit: 300 });
        if (active) setSpaces(Array.isArray(data) ? data : []);
      } catch { if (active) setSpaces([]); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [config, id]);

  if (!config) return <main className="container py-16"><h1 className="text-3xl font-bold">Parking area not found</h1><Link to="/" className="mt-4 inline-block text-primary underline">Return to TheParkingSpace</Link></main>;

  return <main className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border"><div className="container flex items-center justify-between py-4"><Link to="/" className="font-bold">TheParkingSpace</Link><Link to="/list-your-space" className="text-sm font-semibold text-primary">List your space</Link></div></header>
    <div className="container max-w-5xl py-10 sm:py-16">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted-foreground"><Link to="/" className="underline">Home</Link> / <span>Parking in {config.name}</span></nav>
      <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Monthly Parking in {config.name}, Hyderabad</h1>
      <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted-foreground">{config.description} TheParkingSpace helps drivers discover parking and contact space partners. Confirm the price, monthly-pass availability and parking rules with the partner before you travel.</p>
      <section className="mt-10" aria-labelledby="area-listings-title">
        <h2 id="area-listings-title" className="text-2xl font-bold">Parking spaces in {config.name}</h2>
        {loading ? <p className="mt-5 text-muted-foreground">Loading current listings…</p> : spaces.length ? <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {spaces.map((space) => <li key={space.id} className="rounded-2xl border border-border bg-card p-5"><h3 className="text-lg font-semibold">{space.name}</h3><p className="mt-1 text-sm text-muted-foreground">Near {config.name}, Hyderabad</p><p className="mt-3 text-sm">{space.parking_category || space.parking_type || "Parking facility"}</p><p className="mt-2 text-sm text-muted-foreground">{space.car_capacity ? `Car capacity: ${space.car_capacity}` : ""}{space.car_capacity && space.bike_capacity ? " · " : ""}{space.bike_capacity ? `Bike capacity: ${space.bike_capacity}` : ""}</p><p className="mt-2 text-xs text-muted-foreground">Ask the space partner to confirm current monthly availability, price and entry arrangements.</p></li>)}
        </ul> : <p className="mt-5 rounded-xl border border-border p-5 text-muted-foreground">There are no current public listings for {config.name} in this directory. Check again later or search nearby areas.</p>}
      </section>
      <section className="mt-12 rounded-2xl bg-muted p-6"><h2 className="text-xl font-bold">Looking for monthly parking in {config.name}?</h2><p className="mt-2 text-muted-foreground">Search TheParkingSpace for available spaces and send a request to a space partner. Availability and terms are confirmed by the partner.</p><Link to={`/search?q=${encodeURIComponent(config.name)}`} className="mt-4 inline-flex rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Search parking in {config.name}</Link></section>
      <section className="mt-10"><h2 className="text-xl font-bold">Other Hyderabad parking areas</h2><ul className="mt-4 flex flex-wrap gap-3">{Object.entries(AREA_CONFIG).filter(([slug]) => slug !== id).map(([slug, area]) => <li key={slug}><a className="text-primary underline underline-offset-4" href={`/parking/${slug}/`}>{area.name}</a></li>)}</ul></section>
      <p className="mt-10 text-sm text-muted-foreground">Have an unused parking space? <Link to="/list-your-space" className="font-semibold text-primary underline">Learn how to list it</Link>.</p>
    </div>
  </main>;
};
export default AreaParkingPage;
