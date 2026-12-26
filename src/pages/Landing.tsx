import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, CalendarCheck, CalendarRange, KeyRound, Navigation, Phone, Search as SearchIcon, Star, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/Brand";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ApartmentScene } from "@/components/landing/ApartmentScene";
import { EarningsCalculator } from "@/components/landing/EarningsCalculator";
import { DemandAreasLanding } from "@/components/DemandAreas";
import { AreaCheck, CityCountsPublic } from "@/components/CityCounts";
import { LockedMap } from "@/components/LockedMap";
import AddToHomeScreen from "@/components/landing/AddToHomeScreen";

// Palette: night sky + streetlight amber.
// White text = the parking side. Amber = the earning side. This runs through the whole page.
const INK = "#0F1A2E";
const NIGHT = "#0A1222";
const AMBER = "#FFB547";
const display = { fontFamily: "'Bricolage Grotesque', Inter, system-ui, sans-serif" };

const parkSteps = [
  { title: "Find a space near you", text: "Search your area, pick a space and ask for a monthly pass." },
  { title: "Show your arrival code", text: "When the Space Provider accepts, you get a 4-digit code. Show it at the gate on the first day." },
  { title: "Pay for 30 days, then come and go", text: "Pay the Space Provider by cash or UPI on the first day. After that you need no code." },
];

const earnSteps = [
  { title: "List your space", text: "Add the location and your price for 30 days." },
  { title: "Accept the requests you want", text: "You see the name, start date, vehicle number and rating first." },
  { title: "Enter the code and collect", text: "The Space Seeker shows a code on the first day. You collect the full 30 days at your gate." },
];

const trust = [
  { icon: KeyRound, title: "A code starts every pass", text: "A pass starts only when the Space Provider enters the Space Seeker's arrival code. Nobody can start it alone." },
  { icon: BadgeCheck, title: "Verified badge", text: "People we have checked carry a blue tick next to their name." },
  { icon: Star, title: "Ratings on both sides", text: "Space Seekers rate spaces. Space Providers rate Space Seekers." },
  { icon: Phone, title: "Know who you're dealing with", text: "Space Seekers see the Space Provider's name, and their number if the provider chooses to share it. The Space Seeker's number is shared only after accepting." },
];

// What the app is, said plainly
const promisesList = [
  { title: "We show only what we know", text: "Real places and real prices. No made-up numbers." },
  { title: "We say when we're not sure", text: "A place we haven't checked is marked \"Parking not confirmed yet\"." },
  { title: "You pay at the location", text: "Cash or UPI to the Space Provider. There is no platform fee right now." },
  { title: "Public parking: charges may apply", text: "We show public parking locations for information and directions only. Check charges and rules with the operator, and pay them directly. TPS does not collect these charges or take bookings for public parking." },
];

const faqs = [
  { q: "Do I need two accounts to park and to list a space?", a: "No. One account does both. You just can't book your own space." },
  { q: "Do I need an email to sign up?", a: "No. A name, a mobile number and a password are enough." },
  { q: "How does a monthly pass work?", a: "It covers 30 days for one vehicle. Show your code on the first day, pay for the 30 days at the location, then come and go any time. You can ask for 30 more days when you need them." },
  { q: "How is the price worked out?", a: "The Space Provider sets one price for 30 days. You can offer a lower price, and the Space Provider accepts or declines it." },
  { q: "Can I park for just an hour?", a: "Not in a Space Provider's space for now. Those are booked with a 30-day pass. For a short stop, the app shows public parking near you, such as metro stations, malls and bus stations, with directions." },
  { q: "Can I book the public parking shown in the app?", a: "No. Public parking locations such as metro stations, railway stations, bus stations and malls are shown for information and directions only. Charges may apply. Check the rates and rules with the operator and pay directly at the location. TPS does not take bookings or collect payment for public parking." },
  { q: "What is event parking?", a: "It shows temporary parking places for selected events, with dates and directions. Follow the traffic police instructions." },
  { q: "What kind of space can I list?", a: "Any safe spot where a car or bike can park: an apartment slot, a house gate, a driveway, an empty plot or a shop front after hours." },
  { q: "Can I pay online?", a: "Not yet. You pay at the location by cash or UPI. Paying in the app is coming." },
];

const amberButton = "h-14 rounded-full text-base font-semibold hover:opacity-90";

const LandingHeader = () => (
  <header className="sticky top-[env(safe-area-inset-top,0px)] z-40 border-b border-blue-100/80 bg-white/95 text-slate-900 shadow-sm backdrop-blur-xl">
    <div className="container flex h-[4.5rem] items-center justify-between gap-3">
      <Brand size="sm" />
      <nav aria-label="Page sections" className="hidden items-center gap-7 text-sm font-semibold text-slate-600 lg:flex">
        <Link to="/parking" className="hover:text-primary">Parking Locations</Link>
        <a href="#ways" className="hover:text-primary">Parking types</a>
        <a href="#how" className="hover:text-primary">How it works</a>
        <a href="#earn" className="hover:text-primary">What you can earn</a>
        <a href="#faq" className="hover:text-primary">Questions</a>
      </nav>
      <div className="flex items-center gap-2">
        <Button asChild variant="outline" size="sm" className="hidden h-10 rounded-full border-primary px-4 font-semibold text-primary hover:bg-primary/5 sm:inline-flex">
          <Link to="/signup">List Your Space</Link>
        </Button>
        <Button asChild size="sm" className="h-10 rounded-full bg-primary px-5 font-semibold text-white shadow-sm hover:bg-primary/90">
          <Link to="/login">Login / Sign Up</Link>
        </Button>
      </div>
    </div>
  </header>
);

const Steps = ({ steps, onDark = false }: { steps: { title: string; text: string }[]; onDark?: boolean }) => (
  <ol className="mt-8 space-y-6">
    {steps.map((s, i) => (
      <li key={s.title} className="flex gap-4">
        <span
          aria-hidden
          style={{ ...display, ...(onDark ? { background: AMBER, color: INK } : { background: INK, color: "#fff" }) }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-bold"
        >
          {i + 1}
        </span>
        <div>
          <p className={`text-lg font-semibold leading-snug ${onDark ? "text-white" : "text-foreground"}`}>{s.title}</p>
          <p className={`mt-1 leading-relaxed ${onDark ? "text-white/65" : "text-muted-foreground"}`}>{s.text}</p>
        </div>
      </li>
    ))}
  </ol>
);

const Landing = () => {
  const navigate = useNavigate();
  const [searchLocation, setSearchLocation] = useState("");
  const [animationsReady, setAnimationsReady] = useState(false);
  useEffect(() => setAnimationsReady(true), []);

  return (
  <div className={`min-h-screen bg-background text-foreground ${animationsReady ? "landing-animations-ready" : ""}`}>
    <LandingHeader />

    <main>
      {/* Screenshot-inspired responsive homepage hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#f4f8ff] via-white to-[#f7faff] text-slate-950">
        <div className="container relative grid items-center gap-1 pb-8 pt-8 sm:pb-10 sm:pt-12 lg:min-h-[390px] lg:grid-cols-[0.95fr_1.05fr] lg:gap-4 lg:pb-4 lg:pt-8">
          <div className="relative z-10 max-w-xl">
            <h1 style={display} className="text-[2.45rem] font-extrabold leading-[1.02] tracking-[-0.045em] sm:text-5xl lg:text-[3.35rem]">
              Find, List &amp; Book<br />Parking Spaces
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-700 sm:text-lg">
              Public parking, private spaces and direct booking — all in one place.
            </p>
          </div>
          <div className="relative -mt-1 h-[190px] overflow-hidden sm:h-[260px] lg:mt-0 lg:h-[300px]">
            <ApartmentScene className="absolute inset-0 h-full w-full" />
          </div>
          <form
            className="relative z-10 -mt-1 flex min-h-[58px] w-full items-center gap-3 rounded-full border border-blue-100 bg-white p-1.5 pl-5 shadow-[0_8px_28px_rgba(30,64,175,0.10)] sm:col-span-2 sm:mx-auto sm:max-w-5xl"
            onSubmit={(event) => {
              event.preventDefault();
              const query = searchLocation.trim();
              navigate(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
            }}
            role="search"
            aria-label="Find parking"
          >
            <SearchIcon className="h-6 w-6 shrink-0 text-primary" aria-hidden />
            <label className="sr-only" htmlFor="landing-parking-search">Search parking, location or city</label>
            <input
              id="landing-parking-search"
              value={searchLocation}
              onChange={(event) => setSearchLocation(event.target.value)}
              placeholder="Search parking, location or city"
              autoComplete="street-address"
              className="h-12 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500"
            />
            <Button type="submit" size="icon" aria-label="Search" className="h-12 w-14 shrink-0 rounded-full bg-primary text-white hover:bg-primary/90">
              <SearchIcon className="h-5 w-5" />
            </Button>
          </form>
          <div className="grid grid-cols-3 gap-2 py-5 text-center sm:col-span-2 sm:mx-auto sm:w-full sm:max-w-4xl sm:py-6">
            {[
              { icon: Wallet, label: "Pay at the location" },
              { icon: KeyRound, label: "Code on day one" },
              { icon: BadgeCheck, label: "Free to list" },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-center gap-2 border-r border-blue-100 px-1 last:border-0 sm:gap-3">
                <item.icon className="h-6 w-6 shrink-0 text-primary sm:h-7 sm:w-7" aria-hidden />
                <span className="text-xs font-medium text-slate-700 sm:text-sm">{item.label}</span>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3 sm:gap-4">
            {[
              { icon: Navigation, title: "Public Parking", desc: "Directions & details", to: "/parking" },
              { icon: CalendarCheck, title: "Private Spaces", desc: "Request a 30-day pass", to: "/search" },
              { icon: Wallet, title: "Simple & Direct", desc: "Contact the provider and pay directly", to: "/search" },
            ].map((item, index) => (
              <Link key={item.title} to={item.to} className={`group flex min-h-[116px] items-center gap-4 rounded-[1.5rem] border p-4 shadow-[0_5px_18px_rgba(30,64,175,0.06)] transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:min-h-[132px] sm:p-5 ${index === 0 ? "border-blue-200 bg-blue-50/90" : "border-slate-200 bg-white"}`}>
                <item.icon className="h-9 w-9 shrink-0 text-primary sm:h-10 sm:w-10" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span style={display} className="block text-lg font-extrabold leading-tight text-slate-950 sm:text-xl">{item.title}</span>
                  <span className="mt-1 block text-sm leading-snug text-slate-700">{item.desc}</span>
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-white text-primary shadow-sm transition-transform group-hover:translate-x-1"><ArrowRight className="h-4 w-4" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="bg-[#f7faff] pb-7 pt-3">
        <CityCountsPublic />
      </div>

      {/* ── Two ways to park ── */}
      <section id="ways" className="scroll-mt-20 pt-16 sm:pt-24">
        <div className="container">
          <h2 style={display} className="max-w-2xl text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Choose the parking you need</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-[2rem] border border-border bg-card p-7 sm:p-10">
              <Navigation className="h-8 w-8 text-sky-600" aria-hidden />
              <h3 style={display} className="mt-4 text-2xl font-bold tracking-[-0.01em] sm:text-3xl">Public parking</h3>
              <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
                Find public parking locations such as metro stations, malls and railway stations. TPS provides information and directions only. Charges may apply; check the rates and rules with the operator and pay directly at the location.
              </p>
            </div>
            <div className="rounded-[2rem] border border-border bg-card p-7 sm:p-10">
              <CalendarRange className="h-8 w-8" style={{ color: "#B7791F" }} aria-hidden />
              <h3 style={display} className="mt-4 text-2xl font-bold tracking-[-0.01em] sm:text-3xl">Private parking</h3>
              <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
                Request a 30-day pass for a private parking space listed by a Space Provider. The Provider must accept your request, and you pay them directly.
              </p>
            </div>
            <div id="event-parking" className="scroll-mt-24 rounded-[2rem] border border-border bg-card p-7 sm:p-10">
              <CalendarRange className="h-8 w-8 text-amber-600" aria-hidden />
              <h3 style={display} className="mt-4 text-2xl font-bold tracking-[-0.01em] sm:text-3xl">Event parking</h3>
              <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
                Find temporary parking for selected events. Check the dates and directions, and follow the instructions at the location.
              </p>
              <Button asChild variant="outline" className="mt-5">
                <Link to="/event-parking/register">Register as an event parking partner</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── How it works: one panel for each side ── */}
      <section id="how" className="scroll-mt-20 py-16 sm:py-24">
        <div className="container">
          <h2 style={display} className="max-w-2xl text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Three steps, either way</h2>
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col rounded-[2rem] border border-border bg-card p-7 sm:p-10">
              <h3 style={display} className="text-2xl font-bold tracking-[-0.01em] sm:text-3xl">Need a monthly pass?</h3>
              <Steps steps={parkSteps} />
              <Button asChild size="lg" className="mt-10 h-14 w-full rounded-full px-8 text-base font-semibold text-white hover:opacity-90 sm:w-fit" style={{ background: INK }}>
                <Link to="/search">Find parking</Link>
              </Button>
            </div>
            <div className="flex flex-col rounded-[2rem] p-7 text-white sm:p-10" style={{ background: INK }}>
              <h3 style={{ ...display, color: AMBER }} className="text-2xl font-bold tracking-[-0.01em] sm:text-3xl">Have an empty space?</h3>
              <Steps steps={earnSteps} onDark />
              <Button asChild size="lg" className={`mt-10 w-full px-8 sm:w-fit ${amberButton}`} style={{ background: AMBER, color: INK }}>
                <Link to="/signup">List my space</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── What you can earn ── */}
      <section id="earn" className="scroll-mt-20 bg-muted/60 py-16 sm:py-24">
        <div className="container">
          <div className="mb-10 max-w-2xl">
            <h2 style={display} className="text-4xl font-bold tracking-[-0.02em] sm:text-5xl">What could your space earn?</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              You set the price. Pick car or bike and try your own numbers.
            </p>
          </div>
          <EarningsCalculator />
        </div>
      </section>


      <section id="parking-by-area" className="container py-16 sm:py-20" aria-labelledby="parking-by-area-title">
        <h2 id="parking-by-area-title" style={display} className="text-3xl font-bold tracking-[-0.02em] sm:text-4xl">Parking by area in Hyderabad</h2>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted-foreground">Explore monthly parking options in popular Hyderabad neighbourhoods.</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Gachibowli", "/parking/gachibowli/"], ["Madhapur", "/parking/madhapur/"],
            ["Kukatpally", "/parking/kukatpally/"], ["Hitech City", "/parking/hitech-city/"],
            ["Kondapur", "/parking/kondapur/"], ["Banjara Hills", "/parking/banjara-hills/"],
          ].map(([area, href]) => <li key={href}><a href={href} className="block rounded-2xl border border-border bg-card px-5 py-4 font-semibold transition-colors hover:border-primary hover:text-primary">{area} parking in Hyderabad <span aria-hidden>→</span></a></li>)}
        </ul>
        <p className="mt-6 text-sm text-muted-foreground">Have an unused parking space? <a href="/list-your-space/" className="font-semibold text-primary underline underline-offset-4">Earn from your empty parking space in Hyderabad</a>.</p>
      </section>

      {/* ── Where people are looking (hidden until there is real data) ── */}
      <DemandAreasLanding ink={INK} amber={AMBER} display={display} />

      {/* ── What we promise ── */}
      <section id="promise" className="scroll-mt-20 py-14 sm:py-20">
        <div className="container">
          <h2 style={display} className="max-w-2xl text-3xl font-bold tracking-[-0.02em] sm:text-4xl">What we promise</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {promisesList.map((pr) => (
              <div key={pr.title} className="flex h-full gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
                <span aria-hidden className="mt-1 h-10 w-1 shrink-0 rounded-full" style={{ background: AMBER }} />
                <div>
                  <p className="text-lg font-semibold">{pr.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{pr.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Safety ── */}
      <section className="py-14 text-white sm:py-20" style={{ background: INK }}>
        <div className="container">
          <h2 style={display} className="max-w-2xl text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">Safe for both sides</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trust.map((t) => (
              <div key={t.title} className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
                <t.icon className="h-7 w-7" style={{ color: AMBER }} aria-hidden />
                <p className="mt-4 text-base font-semibold leading-snug text-white">{t.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-white/65">{t.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Questions ── */}
      <section id="faq" className="scroll-mt-20 py-16 text-white sm:py-24" style={{ background: NIGHT }}>
        <div className="container">
          <div className="mx-auto mb-9 max-w-2xl text-center sm:mb-12">
            <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: AMBER }}>TPS · Help centre</p>
            <h2 style={display} className="mt-3 text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">Frequently asked questions</h2>
            <p className="mt-4 text-base leading-relaxed text-white/65 sm:text-lg">Everything you need to know about finding parking and listing your space.</p>
          </div>
          <div className="mx-auto max-w-4xl rounded-3xl border border-white/15 bg-white/[0.04] px-5 py-2 shadow-xl sm:px-8 sm:py-4">
            <Accordion type="single" collapsible className="w-full">
              {faqs.map((f, n) => (
                <AccordionItem key={f.q} value={`q${n}`} className="border-white/15">
                  <AccordionTrigger className="py-5 text-left text-base font-semibold text-white hover:no-underline hover:text-white/80 sm:py-6 sm:text-lg">{f.q}</AccordionTrigger>
                  <AccordionContent className="max-w-3xl pb-5 text-sm leading-relaxed text-white/70 sm:pb-6 sm:text-base">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </section>

      {/* ── Mobile apps coming soon ── */}
      <section id="mobile-apps" className="scroll-mt-20 py-12 sm:py-16">
        <div className="container">
          <div className="overflow-hidden rounded-3xl px-6 py-9 text-white sm:px-10 sm:py-12" style={{ background: INK }}>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-[0.16em]" style={{ background: "rgba(255,181,71,0.16)", color: AMBER }}>
                Coming soon
              </span>
              <h2 style={display} className="mt-4 text-2xl font-bold tracking-[-0.02em] text-white sm:text-3xl">
                TPS is coming to your phone!
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
                We’re working on Android and iPhone apps. Until then, enjoy the full TPS experience on our website.
              </p>
              <Button asChild size="lg" className="mt-6 h-12 rounded-full px-7 font-semibold hover:opacity-90" style={{ background: AMBER, color: INK }}>
                <Link to="/search">Explore TPS on Web</Link>
              </Button>
              <div className="flex justify-center">
                <AddToHomeScreen />
              </div>
              <p className="mt-3 text-xs text-white/55">Android · iPhone · Coming soon</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Final call ── */}
      <section className="container pb-12 sm:pb-16">
        <div className="rounded-3xl border border-white/5 p-4 text-white sm:p-5" style={{ background: NIGHT }}>
          <div className="rounded-2xl p-5 sm:p-7" style={{ background: "#101D33" }}>
            <h2 style={display} className="text-xl font-bold tracking-[-0.02em] text-white sm:text-2xl">Ready to get started with TPS?</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70 sm:text-base">Find your parking space or start earning from the space you own.</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button asChild size="lg" className="h-11 rounded-full px-5 font-semibold hover:opacity-90" style={{ background: AMBER, color: INK }}>
                <Link to="/signup">Sign up free</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 rounded-full border-white/30 bg-white/5 px-5 text-white hover:bg-white/10 hover:text-white">
                <Link to="/login">Log in</Link>
              </Button>
            </div>
            <p className="mt-3 text-xs text-white/65">One account. Two ways to use TPS. No joining fee.</p>
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t border-border pb-[env(safe-area-inset-bottom,0px)]">
      <div className="container flex flex-col gap-6 py-8 text-sm text-muted-foreground">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 TheParkingSpace. support@theparkingspace.in</p>
          <nav aria-label="Site links" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/parking" className="hover:text-foreground">Parking Locations</Link>
            <Link to="/about" className="hover:text-foreground">About</Link>
            <Link to="/help" className="hover:text-foreground">Help</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link to="/terms" className="hover:text-foreground">Terms</Link>
            <a href="#mobile-apps" className="hover:text-foreground">Mobile apps coming soon</a>
          </nav>
        </div>
        <section aria-labelledby="footer-parking-areas" className="space-y-3">
          <h2 id="footer-parking-areas" className="text-base font-semibold text-foreground"><Link to="/parking" className="hover:text-primary">Parking Locations</Link></h2>
          <nav aria-label="Parking by area" className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="/parking/gachibowli/" className="hover:text-foreground">Gachibowli parking</a>
            <a href="/parking/madhapur/" className="hover:text-foreground">Madhapur parking</a>
            <a href="/parking/kukatpally/" className="hover:text-foreground">Kukatpally parking</a>
            <a href="/parking/hitech-city/" className="hover:text-foreground">Hitech City parking</a>
            <a href="/parking/kondapur/" className="hover:text-foreground">Kondapur parking</a>
            <a href="/parking/banjara-hills/" className="hover:text-foreground">Banjara Hills parking</a>
            <a href="/list-your-space/" className="hover:text-foreground">List your space</a>
          </nav>
        </section>
      </div>
    </footer>
  </div>
  );
};

export default Landing;
