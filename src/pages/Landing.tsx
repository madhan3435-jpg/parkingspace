import { Link } from "react-router-dom";
import { Banknote, Clock, Eye, KeyRound, Phone, Star, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/Brand";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { AerialLot } from "@/components/landing/AerialLot";
import { Explainer } from "@/components/landing/Explainer";
import { EarningsCalculator } from "@/components/landing/EarningsCalculator";

// Palette: midnight asphalt + sodium streetlight
const INK = "#0F1A2E";
const AMBER = "#FFB547";
const display = { fontFamily: "'Bricolage Grotesque', Inter, system-ui, sans-serif" };

const trust = [
  { icon: KeyRound, title: "Two codes, every booking", text: "Parking starts only when the space partner enters the car partner's arrival code, and ends with the leaving code. Nobody can start it alone." },
  { icon: BadgeCheck, title: "Verified badge", text: "People we have checked carry a blue tick next to their name, on listings and on requests." },
  { icon: Star, title: "Ratings on both sides", text: "Car partners rate spaces. Space partners rate car partners. You see the rating before you accept or book." },
  { icon: Phone, title: "Numbers shared after accepting", text: "Phone numbers appear only once a booking is accepted, never on a public listing." },
];

const faqs = [
  { q: "Do I need two accounts to park and to list a space?", a: "No. One account does both. You can book parking and list your own space from the same login. You just can't book your own space." },
  { q: "Do I need an email to sign up?", a: "No. A name, a mobile number and a password are enough. You log in with your mobile number." },
  { q: "How is the price worked out?", a: "Your in time is saved when the arrival code is entered, and your out time when the leaving code is entered. You pay for that time in 30-minute steps, rounded up, with a minimum of 30 minutes. At ₹30 an hour, 1 hour 10 minutes costs ₹45." },
  { q: "Can I park monthly?", a: "Yes, where the space partner offers a monthly pass. You get 30 days for one vehicle at a fixed price. Show your arrival code on the first day, pay the month at the location, then come and go any time with no code." },
  { q: "What kind of space can I list?", a: "Any safe spot where a car or bike can park: a house gate, a driveway, an empty plot, or a shop front after hours. You choose the price, or list it free." },
  { q: "What if nobody answers, or the car partner doesn't come?", a: "A request nobody answers is cancelled 30 minutes after the booked start time. An accepted booking where the car partner never arrives is cancelled when the booked time ends. Nothing is charged." },
  { q: "Can I pay online?", a: "Not yet. You pay at the location by cash or UPI. In-app payment is coming." },
];

const LandingHeader = () => (
  <header className="sticky top-[env(safe-area-inset-top,0px)] z-40 border-b border-white/10 backdrop-blur-md" style={{ background: "rgba(15,26,46,0.88)" }}>
    <div className="container flex h-16 items-center justify-between gap-4">
      <Brand size="sm" tone="onDark" />
      <nav aria-label="Page sections" className="hidden items-center gap-7 text-sm font-medium text-white/70 md:flex">
        <a href="#why" className="hover:text-white">Why we built it</a>
        <a href="#how" className="hover:text-white">How it works</a>
        <a href="#earn" className="hover:text-white">Earn</a>
        <a href="#faq" className="hover:text-white">Questions</a>
      </nav>
      <div className="flex items-center gap-2">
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

const Landing = () => (
  <div className="min-h-screen bg-background text-foreground">
    <LandingHeader />

    <main>
      {/* ── Hero ── */}
      <section className="relative overflow-hidden text-white" style={{ background: INK }}>
        <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[36rem] w-[36rem] rounded-full opacity-30 blur-3xl" style={{ background: `radial-gradient(circle, ${AMBER}, transparent 65%)` }} />
        <div className="container relative grid gap-12 py-14 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:py-28">
          <div className="max-w-xl">
            <h1 style={display} className="text-white text-[2.6rem] font-extrabold leading-[0.98] tracking-[-0.03em] sm:text-[4.2rem] lg:text-[4.8rem]">
              Your empty space is someone’s parking spot.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-white/70">
              TheParkingSpace connects people who have parking they aren’t using with drivers who need a place to stop, by the hour or by the month.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-14 rounded-full px-8 text-base font-semibold hover:opacity-90" style={{ background: AMBER, color: INK }}>
                <Link to="/search">Find parking</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-14 rounded-full border-white/30 bg-white/5 px-8 text-base font-semibold text-white hover:bg-white/10 hover:text-white">
                <a href="#earn">Earn from your space</a>
              </Button>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 border-t border-white/10 pt-6 text-sm text-white/60">
              <span>Free to join</span>
              <span>Pay at the location</span>
              <span>Starting in Hyderabad</span>
            </div>
          </div>
          <div className="relative">
            <AerialLot className="w-full drop-shadow-[0_40px_60px_rgba(0,0,0,0.5)]" />
          </div>
        </div>
      </section>

      {/* ── Why ── */}
      <section id="why" className="scroll-mt-20 py-20 sm:py-28">
        <div className="container grid gap-14 lg:grid-cols-[1fr_1fr] lg:items-start">
          <h2 style={display} className="text-4xl font-bold leading-[1.05] tracking-[-0.02em] sm:text-5xl">
            The street is full. The gate next to it is empty.
          </h2>
          <div className="space-y-5 text-lg leading-relaxed text-muted-foreground">
            <p>
              In a busy area, finding a place to stop can take longer than the errand itself. People circle the block, park on the road, and come back to a challan or a scratched door.
            </p>
            <p>
              Meanwhile there is space nobody is using: a house gate while the family is at work, an empty plot, a shop front after closing.
            </p>
            <p className="text-foreground font-medium">
              We built TheParkingSpace to put those two together, with simple codes so both sides know the other is real.
            </p>
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how" className="scroll-mt-20 bg-muted/50 py-20 sm:py-28">
        <div className="container space-y-12">
          <div className="max-w-2xl">
            <h2 style={display} className="text-4xl font-bold tracking-[-0.02em] sm:text-5xl">See how it works</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              Pick a side and watch it play, or tap any step.
            </p>
          </div>
          <Explainer />
        </div>
      </section>

      {/* ── Earn ── */}
      <section id="earn" className="scroll-mt-20 py-20 sm:py-28">
        <div className="container">
          <div className="mb-12 max-w-2xl">
            <h2 style={display} className="text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Earn from the space you already have</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              You set the price per hour, and you can also offer a monthly pass at a fixed price. When someone parks, you collect the money at your gate. Move the sliders to try your own numbers.
            </p>
          </div>
          <EarningsCalculator />
          <div className="mt-12 grid gap-8 sm:grid-cols-3">
            {[
              { icon: Clock, title: "Your hours", text: "Accept only the requests that suit you. Decline the rest." },
              { icon: Eye, title: "You see who’s coming", text: "Name, time, rating and verified tick come with every request." },
              { icon: Banknote, title: "Paid on the spot", text: "Cash or UPI in your hand before the car leaves." },
            ].map((f) => (
              <div key={f.title}>
                <f.icon className="h-6 w-6" style={{ color: "#C98200" }} aria-hidden />
                <p className="mt-3 text-lg font-semibold">{f.title}</p>
                <p className="mt-1 leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
          <Button asChild size="lg" className="mt-12 h-14 rounded-full px-8 text-base font-semibold text-white hover:opacity-90" style={{ background: INK }}>
            <Link to="/signup">Sign up and list your space</Link>
          </Button>
        </div>
      </section>

      {/* ── Trust ── */}
      <section className="py-20 text-white sm:py-28" style={{ background: INK }}>
        <div className="container">
          <h2 style={display} className="max-w-2xl text-white text-4xl font-bold tracking-[-0.02em] sm:text-5xl">Built so both sides can trust it</h2>
          <div className="mt-14 grid gap-px overflow-hidden rounded-3xl bg-white/10 sm:grid-cols-2">
            {trust.map((t) => (
              <div key={t.title} className="p-7 sm:p-9" style={{ background: INK }}>
                <t.icon className="h-7 w-7" style={{ color: AMBER }} aria-hidden />
                <p className="mt-5 text-xl font-semibold">{t.title}</p>
                <p className="mt-2 leading-relaxed text-white/65">{t.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section id="faq" className="scroll-mt-20 py-20 sm:py-28">
        <div className="container grid gap-10 lg:grid-cols-[1fr_1.6fr]">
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
      <section className="container pb-20 sm:pb-28">
        <div className="relative overflow-hidden rounded-[2rem] p-10 text-white sm:p-14" style={{ background: INK }}>
          <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-20 h-80 w-80 rounded-full opacity-40 blur-3xl" style={{ background: AMBER }} />
          <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-lg">
              <h2 style={display} className="text-white text-3xl font-bold tracking-[-0.02em] sm:text-4xl">Park or earn with one account</h2>
              <p className="mt-3 text-white/70">Sign up free with just your mobile number.</p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button asChild size="lg" className="h-14 rounded-full px-9 text-base font-semibold hover:opacity-90" style={{ background: AMBER, color: INK }}>
                <Link to="/signup">Sign up</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-14 rounded-full border-white/30 bg-transparent px-9 text-base font-semibold text-white hover:bg-white/10 hover:text-white">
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
