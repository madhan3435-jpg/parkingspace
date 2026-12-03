import { Link } from "react-router-dom";

const AREAS = [
  ["gachibowli", "Gachibowli"], ["madhapur", "Madhapur"], ["kukatpally", "Kukatpally"],
  ["hitech-city", "HITEC City"], ["kondapur", "Kondapur"], ["banjara-hills", "Banjara Hills"],
  ["financial-district", "Financial District"], ["nanakramguda", "Nanakramguda"],
  ["jubilee-hills", "Jubilee Hills"], ["manikonda", "Manikonda"], ["miyapur", "Miyapur"],
  ["ameerpet", "Ameerpet"], ["begumpet", "Begumpet"], ["secunderabad", "Secunderabad"],
  ["kondapur-extension", "Kondapur Extension"], ["raidurg", "Raidurg"],
] as const;

export default function ParkingAreasIndex() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="container flex items-center justify-between py-4">
          <Link to="/" className="font-bold">TheParkingSpace</Link>
          <Link to="/list-your-space" className="text-sm font-semibold text-primary">List your space</Link>
        </div>
      </header>
      <div className="container max-w-5xl py-12 sm:py-16">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted-foreground">
          <Link to="/" className="underline">Home</Link> / Parking Locations
        </nav>
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Parking Locations in Hyderabad</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted-foreground">
          Browse parking locations across Hyderabad. Choose an area to explore monthly parking information and available options. Area-specific availability and prices are shown only when verified public listing data is available. Exact private-space locations and owner details remain private.
        </p>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {AREAS.map(([slug, name]) => (
            <li key={slug} className="rounded-xl border border-border bg-card p-5">
              <Link className="font-semibold text-primary underline underline-offset-4" to={`/parking/${slug}`}>{name}</Link>
              <p className="mt-2 text-sm text-muted-foreground">Explore the area guide and check verified parking information.</p>
            </li>
          ))}
        </ul>
        <section className="mt-12 rounded-2xl border border-border bg-card p-6">
          <h2 className="text-xl font-bold">Have an unused parking space?</h2>
          <p className="mt-2 text-muted-foreground">List a suitable car or bike parking space and help drivers looking for monthly parking.</p>
          <Link to="/list-your-space" className="mt-4 inline-flex rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">List your space</Link>
        </section>
      </div>
    </main>
  );
}
