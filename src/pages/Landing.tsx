import { Link } from "react-router-dom";
import { Banknote, Clock, Eye, KeyRound, Phone, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/Brand";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ParkingBays, RetroBike, RetroSedan } from "@/components/landing/Illustrations";
import { Explainer } from "@/components/landing/Explainer";
import { EarningsCalculator } from "@/components/landing/EarningsCalculator";

const trust = [
  { icon: KeyRound, title: "Two codes, every booking", text: "The timer starts only when the space partner enters the car partner's arrival code, and stops with the leaving code. Nobody can start the clock alone." },
  { icon: Phone, title: "Numbers shared after accepting", text: "Phone numbers are shown to the other person only once a booking is accepted." },
  { icon: Star, title: "Ratings on both sides", text: "Car partners rate spaces. Space partners rate car partners. Everyone can see who they are dealing with." },
  { icon: Banknote, title: "Pay at the spot", text: "Car partners pay the space partner directly by cash or UPI, only for the time they parked." },
];

const faqs = [
  { q: "Do I need two accounts to park and to list a space?", a: "No. One account does both. You can book parking and list your own space from the same login. You just can't book your own space." },
  { q: "How is the price worked out?", a: "Parking is billed in 30-minute steps, rounded up, with a minimum of 30 minutes. At ₹30 an hour, 10 minutes costs ₹15, 31 minutes costs ₹30, and 1 hour 10 minutes costs ₹45." },
  { q: "What kind of space can I list?", a: "Any safe spot where a car or bike can park: a house gate, a driveway, an empty plot, or a shop front after hours. You choose the price, or list it free." },
  { q: "What if the space partner doesn't answer, or the car partner doesn't come?", a: "A request nobody answers is cancelled 30 minutes after the booked start time. An accepted booking where the car partner never arrives is cancelled when the booked time ends. Nothing is charged in either case." },
  { q: "Can I pay online?", a: "Not yet. For now you pay at the location by cash or UPI. In-app payment is coming." },
  { q: "Where is TheParkingSpace available?", a: "We're starting in Hyderabad. Anyone can list a space, so the map grows as more space partners join." },
];

const LandingHeader = () => (
  <header className="sticky top-[env(safe-area-inset-top,0px)] z-40 border-b border-border bg-background/90 backdrop-blur">
    <div className="container flex h-16 items-center justify-between gap-4">
      <Brand size="sm" />
      <nav aria-label="Page sections" className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
        <a href="#why" className="hover:text-foreground">Why we built it</a>
        <a href="#how" className="hover:text-foreground">How it works</a>
        <a href="#earn" className="hover:text-foreground">Earn</a>
        <a href="#faq" className="hover:text-foreground">Questions</a>
      </nav>
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="h-10">
          <Link to="/login">Log in</Link>
        </Button>
        <Button asChild size="sm" className="h-10 rounded-xl px-4">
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
      {/* ── Hero: an asphalt strip with painted bays ── */}
      <section className="relative overflow-hidden bg-[#13233f] text-white">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "6px 6px" }}
        />
        <div className="container relative grid gap-12 py-16 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:items-end lg:py-24">
          <div className="max-w-xl space-y-6">
            <h1 className="text-white text-[2.4rem] font-bold leading-[1.04] tracking-tight text-balance sm:text-6xl">
              Empty driveways. Crowded streets. Let's connect them.
            </h1>
            <p className="max-w-md text-lg leading-relaxed text-white/75">
              TheParkingSpace lets people rent out the parking they aren't using, by the hour, to drivers who need a place to stop.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-14 rounded-2xl bg-[#f4c430] px-6 text-base font-semibold text-[#13233f] hover:bg-[#ffd447]">
                <Link to="/search">Find parking</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-14 rounded-2xl border-2 border-white/40 bg-transparent px-6 text-base font-semibold text-white hover:bg-white/10 hover:text-white">
                <a href="#earn">Earn from your space</a>
              </Button>
            </div>
            <p className="text-sm text-white/60">Free to join · Pay at the location · Starting in Hyderabad</p>
          </div>
          <ParkingBays className="w-full" />
        </div>
      </section>

      {/* ── Why ── */}
      <section id="why" className="scroll-mt-20 container py-20 sm:py-24">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div className="max-w-xl space-y-5">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Why we built it</h2>
            <p className="text-lg leading-relaxed text-muted-foreground">
              In a busy area, finding a place to stop can take longer than the errand itself. People circle the block, park on the road, and come back to a challan or a scratched door.
            </p>
            <p className="text-lg leading-relaxed text-muted-foreground">
              Meanwhile, the same streets are full of space nobody is using: a house gate while the family is at work, an empty plot, a shop front after closing. TheParkingSpace puts those two together, with simple codes so both sides know the other is real.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <figure className="rounded-[1.75rem] bg-secondary p-5">
              <div className="flex h-28 items-end justify-center gap-1">
                <RetroSedan className="w-1/2 -mr-6" body="#c9ced6" title="" />
                <RetroBike className="w-1/3" body="#8d96a3" title="" />
              </div>
              <figcaption className="mt-4 text-sm font-medium leading-snug">On the road: no place to stop</figcaption>
            </figure>
            <figure className="rounded-[1.75rem] border-2 border-dashed border-[#d9a400] bg-[#fff8e1] p-5 dark:bg-[#2a2410]">
              <div className="flex h-28 items-center justify-center">
                <span className="text-6xl font-bold text-[#d9a400]">P</span>
              </div>
              <figcaption className="mt-4 text-sm font-medium leading-snug text-foreground">Behind the gate: a spot sitting empty</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ── How it works: animated walkthrough ── */}
      <section id="how" className="scroll-mt-20 border-y border-border bg-muted/40 py-20 sm:py-24">
        <div className="container space-y-10">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">See how it works</h2>
            <p className="text-lg leading-relaxed text-muted-foreground">
              Every booking follows the same steps, on both sides. Pick a side and watch it play, or tap any step.
            </p>
          </div>
          <Explainer />
        </div>
      </section>

      {/* ── Earn ── */}
      <section id="earn" className="scroll-mt-20 container py-20 sm:py-24">
        <div className="mb-10 max-w-2xl space-y-3">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">How you earn from your space</h2>
          <p className="text-lg leading-relaxed text-muted-foreground">
            You set the price per hour. When someone parks, you collect the money directly at your gate. Move the sliders to try your own numbers.
          </p>
        </div>
        <EarningsCalculator />
        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          {[
            { icon: Clock, title: "Your hours", text: "Accept only the requests that suit you. Decline the rest." },
            { icon: Eye, title: "You see who's coming", text: "Name, time and rating come with every request." },
            { icon: Banknote, title: "Paid on the spot", text: "Cash or UPI in your hand before the car leaves." },
          ].map((f) => (
            <div key={f.title} className="flex gap-3">
              <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold">{f.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
        <Button asChild size="lg" className="mt-10 h-14 rounded-2xl px-6 text-base">
          <Link to="/signup">Sign up and list your space</Link>
        </Button>
      </section>

      {/* ── Trust ── */}
      <section className="bg-[#13233f] py-20 text-white sm:py-24">
        <div className="container">
          <h2 className="max-w-xl text-white text-3xl font-bold tracking-tight sm:text-4xl">Built so both sides can trust it</h2>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {trust.map((t) => (
              <div key={t.title} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f4c430] text-[#13233f]">
                  <t.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="text-lg font-semibold">{t.title}</p>
                  <p className="mt-1 leading-relaxed text-white/70">{t.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section id="faq" className="scroll-mt-20 container py-20 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr]">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Questions people ask</h2>
          <Accordion type="single" collapsible className="w-full">
            {faqs.map((f, n) => (
              <AccordionItem key={f.q} value={`q${n}`}>
                <AccordionTrigger className="text-left text-base font-semibold">{f.q}</AccordionTrigger>
                <AccordionContent className="text-base leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* ── Final call ── */}
      <section className="container pb-20 sm:pb-24">
        <div className="flex flex-col items-start gap-6 rounded-[2rem] border-2 border-border bg-card p-8 sm:p-12 md:flex-row md:items-center md:justify-between">
          <div className="max-w-lg space-y-2">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Park or earn with one account</h2>
            <p className="text-muted-foreground">Sign up free. You can book parking and list a space from the same login.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button asChild size="lg" className="h-14 rounded-2xl px-8 text-base">
              <Link to="/signup">Sign up</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-14 rounded-2xl border-2 px-8 text-base">
              <Link to="/login">Log in</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t border-border pb-[env(safe-area-inset-bottom,0px)]">
      <div className="container flex flex-col gap-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 TheParkingSpace · support@theparkingspace.in</p>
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
