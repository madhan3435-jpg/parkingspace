import { Link } from "react-router-dom";
import { BadgeCheck, KeyRound, Phone, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/Brand";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ApartmentScene } from "@/components/landing/ApartmentScene";
import { EarningsCalculator } from "@/components/landing/EarningsCalculator";

// Palette: night sky + streetlight amber.
// White text = the parking side. Amber = the earning side. This runs through the whole page.
const INK = "#0F1A2E";
const NIGHT = "#0A1222";
const AMBER = "#FFB547";
const display = { fontFamily: "'Bricolage Grotesque', Inter, system-ui, sans-serif" };

const parkSteps = [
  { title: "Find a space near you", text: "Search your area, pick a space and send a request." },
  { title: "Show your arrival code", text: "When the space partner accepts, you get a 4-digit code. Show it at the gate." },
  { title: "Show your leaving code and pay", text: "You pay only for the time you parked, by cash or UPI." },
];

const earnSteps = [
  { title: "List your space", text: "Add the location and your price per hour. You can offer a monthly pass too." },
  { title: "Accept the requests you want", text: "You see the name, time, vehicle number and rating first." },
  { title: "Enter the codes and collect", text: "The car partner shows a code on arrival and on leaving. You collect the money at your gate." },
];

const trust = [
  { icon: KeyRound, title: "Two codes, every booking", text: "Parking starts with the arrival code and ends with the leaving code. Nobody can start it alone." },
  { icon: BadgeCheck, title: "Verified badge", text: "People we have checked carry a blue tick next to their name." },
  { icon: Star, title: "Ratings on both sides", text: "Car partners rate spaces. Space partners rate car partners." },
  { icon: Phone, title: "Know who you're dealing with", text: "Car partners see the space partner's name and number before booking. The car partner's number is shared only after accepting." },
];

const faqs = [
  { q: "Do I need two accounts to park and to list a space?", a: "No. One account does both. You just can't book your own space." },
  { q: "Do I need an email to sign up?", a: "No. A name, a mobile number and a password are enough." },
  { q: "How is the price worked out?", a: "You pay for the time between your arrival code and your leaving code, in 30-minute steps, rounded up. At ₹30 an hour, 1 hour 10 minutes costs ₹45." },
  { q: "Can I park for a month?", a: "Yes, where the space partner offers a monthly pass. It covers 30 days for one vehicle at a fixed price. Show your code on the first day, pay for the month at the location, then come and go any time." },
  { q: "What kind of space can I list?", a: "Any safe spot where a car or bike can park: an apartment slot, a house gate, a driveway, an empty plot or a shop front after hours." },
  { q: "Can I pay online?", a: "Not yet. You pay at the location by cash or UPI. Paying in the app is coming." },
];

const amberButton = "h-14 rounded-full text-base font-semibold hover:opacity-90";
const ghostButton = "h-14 rounded-full border-white/30 bg-white/5 text-base font-semibold text-white hover:bg-white/10 hover:text-white";

const LandingHeader = () => (
  <header className="sticky top-[env(safe-area-inset-top,0px)] z-40 border-b border-white/10 backdrop-blur-md" style={{ background: "rgba(10,18,34,0.86)" }}>
    <div className="container flex h-16 items-center justify-between gap-3">
      <Brand size="sm" tone="onDark" />
      <nav aria-label="Page sections" className="hidden items-center gap-8 text-sm font-medium text-white/70 md:flex">
        <a href="#how" className="hover:text-white">How it works</a>
        <a href="#earn" className="hover:text-white">What you can earn</a>
        <a href="#faq" className="hover:text-white">Questions</a>
      </nav>
      <div className="flex items-center gap-1 sm:gap-2">
        <Button asChild variant="ghost" size="sm" className="h-10 text-white hover:bg-white/10 hover:text-white">
          <Link to="/login">Log in</Link>
        </Button>
        <Button asChild size="sm" className="h-10 rounded-full px-5 font-semibold hover:opacity-90" style={{ background: AMBER, color: INK }}>
          <Link to="/signup">Sign up</Link>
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

const Landing = () => (
  <div className="min-h-screen bg-background text-foreground">
    <LandingHeader />

    <main>
      {/* ── Hero: the two things you can do, and the street scene ── */}
      <section className="relative overflow-hidden text-white" style={{ background: `linear-gradient(180deg, ${NIGHT} 0%, ${INK} 62%, #16233F 100%)` }}>
        <div className="container relative z-10 pt-8 sm:pt-14 lg:pb-[max(9.5rem,12vw)] lg:pt-10">
          <div className="max-w-[34rem] xl:max-w-[40rem]">
            <h1 style={display} className="text-[2.4rem] font-extrabold leading-[1.03] tracking-[-0.03em] sm:text-[3.3rem] xl:text-[3.65rem]">
              <span className="block text-white">Get quick parking.</span>
              <span className="mt-1 block" style={{ color: AMBER }}>Or earn money with your empty parking space.</span>
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-white/70 sm:mt-5 sm:text-lg">
              Park near you by the hour or by the month. Or list your own space and collect money every time someone parks.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:flex">
              <Button asChild size="lg" className={`px-3 sm:px-8 ${amberButton}`} style={{ background: AMBER, color: INK }}>
                <Link to="/search">Find parking</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className={`px-3 sm:px-8 ${ghostButton}`}>
                <Link to="/signup">List my space</Link>
              </Button>
            </div>
            <p className="mt-5 hidden text-sm text-white/55 sm:block">Free to join. Pay at the location. Starting in Hyderabad.</p>
          </div>
        </div>
        <ApartmentScene className="relative mt-6 block h-[260px] w-full sm:h-[380px] lg:absolute lg:inset-x-0 lg:bottom-0 lg:mt-0 lg:h-[470px] xl:h-[max(520px,32.5vw)]" />
      </section>

      {/* ── How it works: one panel for each side ── */}
      <section id="how" className="scroll-mt-20 py-16 sm:py-24">
        <div className="container">
          <h2 style={display} className="max-w-2xl text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Three steps, either way</h2>
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col rounded-[2rem] border border-border bg-card p-7 sm:p-10">
              <h3 style={display} className="text-2xl font-bold tracking-[-0.01em] sm:text-3xl">Need parking?</h3>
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
              You set the price. Move the sliders to try your own numbers.
            </p>
          </div>
          <EarningsCalculator />
        </div>
      </section>

      {/* ── Safety ── */}
      <section className="py-16 text-white sm:py-24" style={{ background: INK }}>
        <div className="container">
          <h2 style={display} className="max-w-2xl text-4xl font-bold tracking-[-0.02em] text-white sm:text-5xl">Safe for both sides</h2>
          <div className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {trust.map((t) => (
              <div key={t.title}>
                <t.icon className="h-7 w-7" style={{ color: AMBER }} aria-hidden />
                <p className="mt-4 text-lg font-semibold">{t.title}</p>
                <p className="mt-2 leading-relaxed text-white/65">{t.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Questions ── */}
      <section id="faq" className="scroll-mt-20 py-16 sm:py-24">
        <div className="container grid gap-8 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
          <h2 style={display} className="text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Questions people ask</h2>
          <Accordion type="single" collapsible className="w-full">
            {faqs.map((f, n) => (
              <AccordionItem key={f.q} value={`q${n}`}>
                <AccordionTrigger className="text-left text-base font-semibold sm:text-lg">{f.q}</AccordionTrigger>
                <AccordionContent className="text-base leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* ── Final call ── */}
      <section className="container pb-16 sm:pb-24">
        <div className="rounded-[2rem] p-8 text-white sm:p-14" style={{ background: INK }}>
          <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 style={display} className="text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">One account to park and to earn</h2>
              <p className="mt-3 text-white/70">Sign up free with just your mobile number.</p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button asChild size="lg" className={`px-9 ${amberButton}`} style={{ background: AMBER, color: INK }}>
                <Link to="/signup">Sign up</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className={`px-9 ${ghostButton}`}>
                <Link to="/login">Log in</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t border-border pb-[env(safe-area-inset-bottom,0px)]">
      <div className="container flex flex-col gap-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 TheParkingSpace. support@theparkingspace.in</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link to="/about" className="hover:text-foreground">About</Link>
          <Link to="/help" className="hover:text-foreground">Help</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
        </nav>
      </div>
    </footer>
  </div>
);

export default Landing;
