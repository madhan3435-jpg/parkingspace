import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";

const AREA_CONFIG: Record<string, { name: string; description: string }> = {
  gachibowli: { name: "Gachibowli", description: "Explore monthly parking options in Gachibowli, Hyderabad. TheParkingSpace helps drivers find parking options in this neighbourhood." },
  madhapur: { name: "Madhapur", description: "Find monthly parking options in Madhapur, Hyderabad. Check the app for spaces shared by local Space Providers." },
  kukatpally: { name: "Kukatpally", description: "Explore parking options in Kukatpally, Hyderabad. Sign in to review private parking spaces and contact Space Providers." },
  "hitech-city": { name: "Hitech City", description: "Explore monthly parking options in Hitech City, Hyderabad. Sign in to check spaces shared by local Space Providers." },
  kondapur: { name: "Kondapur", description: "Find parking options in Kondapur, Hyderabad. Review available private spaces after signing in to TheParkingSpace." },
  "banjara-hills": { name: "Banjara Hills", description: "Explore parking spaces in Banjara Hills, Hyderabad. Sign in to view private listings and confirm availability with Space Providers." },
  "financial-district": { name: "Financial District", description: "Explore parking options in Hyderabad's Financial District. Check current monthly parking listings and confirm price and access arrangements with the Space Provider." },
  nanakramguda: { name: "Nanakramguda", description: "Find monthly parking options in Nanakramguda, Hyderabad. Review available space details after signing in and confirm current terms with the Space Provider." },
  "jubilee-hills": { name: "Jubilee Hills", description: "Explore parking spaces in Jubilee Hills, Hyderabad. Check current listing details and confirm availability, price and parking rules with the Space Provider." },
  manikonda: { name: "Manikonda", description: "Find parking options in Manikonda, Hyderabad. Explore monthly parking listings and confirm space availability and access details with the Space Provider." },
  miyapur: { name: "Miyapur", description: "Explore monthly parking options in Miyapur, Hyderabad. Sign in to review private-space listings and confirm current availability with the Space Provider." },
  ameerpet: { name: "Ameerpet", description: "Find parking spaces in Ameerpet, Hyderabad. Review current monthly parking options and confirm price, availability and facility rules with the Space Provider." },
  begumpet: { name: "Begumpet", description: "Explore parking options in Begumpet, Hyderabad. Check listed monthly spaces and confirm current access and availability details with the Space Provider." },
  secunderabad: { name: "Secunderabad", description: "Find parking options in Secunderabad. Explore current monthly parking listings in this part of Hyderabad and confirm details with the Space Provider." },
  "kondapur-extension": { name: "Kondapur Extension", description: "Explore additional parking options around Kondapur, Hyderabad. Review current listings and confirm the exact location, price and availability with the Space Provider." },
  raidurg: { name: "Raidurg", description: "Find monthly parking options in Raidurg, Hyderabad. Check current listing details and confirm availability, pricing and access arrangements with the Space Provider." },
};

const AreaParkingPage = () => {
  const { id = "" } = useParams();
  const config = AREA_CONFIG[id];

  useEffect(() => {
    if (!config) return;
    document.title = `Monthly Parking in ${config.name}, Hyderabad | TheParkingSpace`;
    let description = document.querySelector('meta[name="description"]');
    if (!description) { description = document.createElement("meta"); description.setAttribute("name", "description"); document.head.appendChild(description); }
    description.setAttribute("content", config.description);
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement("link"); canonical.setAttribute("rel", "canonical"); document.head.appendChild(canonical); }
    canonical.setAttribute("href", `https://www.theparkingspace.in/parking/${id}/`);
  }, [config, id]);

  if (!config) return <main className="container py-16"><h1 className="text-3xl font-bold">Parking area not found</h1><Link to="/" className="mt-4 inline-block text-primary underline">Return to TheParkingSpace</Link></main>;

  return <main className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border"><div className="container flex items-center justify-between py-4"><Link to="/" className="font-bold">TheParkingSpace</Link><Link to="/list-your-space" className="text-sm font-semibold text-primary">List your space</Link></div></header>
    <div className="container max-w-5xl py-10 sm:py-16">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted-foreground"><Link to="/" className="underline">Home</Link> / <span>Parking in {config.name}</span></nav>
      <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Monthly Parking in {config.name}, Hyderabad</h1>
      <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted-foreground">{config.description} Individual private-space listings, owner details and exact locations are kept private and are available only to signed-in users.</p>
      <section className="mt-10 rounded-2xl border border-border bg-card p-6">
        <h2 className="text-2xl font-bold">Find parking in {config.name}</h2>
        <p className="mt-3 text-muted-foreground">Sign in to view available private parking spaces, review the details shared by Space Providers and send a parking request. Confirm current availability, price and access arrangements with the Space Provider.</p>
        <div className="mt-5 flex flex-wrap gap-3"><Link to="/login" className="inline-flex rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Sign in to view parking</Link><Link to="/signup" className="inline-flex rounded-full border border-border px-6 py-3 font-semibold">Create an account</Link></div>
      </section>
      <section className="mt-12"><h2 className="text-xl font-bold">How to find monthly parking in {config.name}</h2><ol className="mt-4 list-decimal space-y-2 pl-6 text-muted-foreground"><li>Create an account or sign in to TheParkingSpace.</li><li>Search for parking in {config.name} and review available spaces in the app.</li><li>Contact the Space Provider through the app to confirm price, availability and parking rules.</li></ol></section>
      <section className="mt-10"><h2 className="text-xl font-bold">Other Hyderabad parking areas</h2><ul className="mt-4 flex flex-wrap gap-3">{Object.entries(AREA_CONFIG).filter(([slug]) => slug !== id).map(([slug, area]) => <li key={slug}><a className="text-primary underline underline-offset-4" href={`/parking/${slug}/`}>{area.name}</a></li>)}</ul></section>
      <p className="mt-10 text-sm text-muted-foreground">Have an unused parking space? <Link to="/list-your-space" className="font-semibold text-primary underline">Learn how to list it</Link>.</p>
    </div>
  </main>;
};
export default AreaParkingPage;
