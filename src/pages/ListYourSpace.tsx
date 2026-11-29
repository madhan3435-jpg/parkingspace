import { useEffect } from "react";
import { Link } from "react-router-dom";
const DESCRIPTION = "Earn from your empty parking space in Hyderabad. List an unused car or bike parking spot, set your monthly price and receive parking requests through TheParkingSpace.";
const ListYourSpace = () => {
  useEffect(() => {
    document.title = "Earn from Your Empty Parking Space in Hyderabad | TheParkingSpace";
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "description"); document.head.appendChild(meta); }
    meta.setAttribute("content", DESCRIPTION);
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement("link"); canonical.setAttribute("rel", "canonical"); document.head.appendChild(canonical); }
    canonical.setAttribute("href", "https://www.theparkingspace.in/list-your-space/");
  }, []);
  return <main className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border"><div className="container flex items-center justify-between py-4"><Link to="/" className="font-bold">TheParkingSpace</Link><Link to="/login" className="text-sm font-semibold text-primary">Log in</Link></div></header>
    <div className="container max-w-4xl py-12 sm:py-20">
      <p className="text-sm font-semibold uppercase tracking-wide text-primary">For parking space owners in Hyderabad</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Earn from Your Empty Parking Space in Hyderabad</h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground">Have an unused car parking slot, bike space, driveway or another suitable parking spot? List it on TheParkingSpace so people looking for monthly parking can discover it and send you a request.</p>
      <div className="mt-8 flex flex-wrap gap-3"><Link to="/signup" className="rounded-full bg-primary px-7 py-3 font-semibold text-primary-foreground">Sign up and list your space</Link><Link to="/" className="rounded-full border border-border px-7 py-3 font-semibold">Explore parking</Link></div>
      <section className="mt-14 grid gap-6 sm:grid-cols-3"><article className="rounded-2xl border border-border p-5"><h2 className="font-bold">1. Add your space</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Share its location, parking type, capacity, photos and operating details.</p></article><article className="rounded-2xl border border-border p-5"><h2 className="font-bold">2. Set your price</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Choose your monthly price and review each request before accepting it.</p></article><article className="rounded-2xl border border-border p-5"><h2 className="font-bold">3. Welcome your parking partner</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Confirm the arrival code at the location and collect payment directly from the parking partner.</p></article></section>
      <section className="mt-14 rounded-2xl bg-muted p-6 sm:p-8"><h2 className="text-2xl font-bold">Why list with TheParkingSpace?</h2><ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground"><li>Reach people searching for monthly parking in Hyderabad.</li><li>You decide whether to accept a parking request.</li><li>You set the price for your space.</li><li>Listing is currently free, and payment is made directly at the location.</li></ul></section>
      <section className="mt-12"><h2 className="text-xl font-bold">A few things to know</h2><p className="mt-3 leading-relaxed text-muted-foreground">Only list a space you own or are authorised to offer. Make sure it is legally suitable for parking, describe it accurately and confirm access arrangements with the driver. Earnings are not guaranteed; they depend on demand, location, price and accepted bookings.</p></section>
      <p className="mt-10"><Link to="/signup" className="font-semibold text-primary underline underline-offset-4">Create your free account to get started</Link></p>
    </div>
  </main>;
};
export default ListYourSpace;
