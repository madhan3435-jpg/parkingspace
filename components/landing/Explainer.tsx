import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Banknote, Camera, Check, MapPin, Pause, Phone, Play, RotateCcw, Search, Star } from "lucide-react";
import { RetroBike, RetroSedan } from "./Illustrations";

type Track = "car" | "space";

interface Scene {
  title: string;
  caption: string;
  Screen: () => JSX.Element;
}

const SCENE_MS = 4200;

/* ───────── small building blocks for the phone screens ───────── */

const Bar = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center justify-between border-b border-slate-200 px-4 pb-2.5 pt-1 text-[11px] font-semibold text-slate-500">
    {children}
  </div>
);

const BigButton = ({ children, tone = "blue", delay = 0 }: { children: React.ReactNode; tone?: "blue" | "green" | "amber"; delay?: number }) => {
  const color = tone === "green" ? "bg-emerald-600" : tone === "amber" ? "bg-amber-400 text-amber-950" : "bg-blue-600";
  return (
    <motion.div
      initial={{ scale: 1 }}
      animate={{ scale: [1, 0.94, 1] }}
      transition={{ delay, duration: 0.35 }}
      className={`rounded-xl py-3 text-center text-sm font-semibold text-white ${color}`}
    >
      {children}
    </motion.div>
  );
};

const Fade = ({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35 }} className={className}>
    {children}
  </motion.div>
);

const Typing = ({ text, delay = 0.2 }: { text: string; delay?: number }) => (
  <span>
    {text.split("").map((ch, i) => (
      <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + i * 0.07 }}>
        {ch}
      </motion.span>
    ))}
  </span>
);

const Digits = ({ code, typed = false, delay = 0.3 }: { code: string; typed?: boolean; delay?: number }) => (
  <div className="flex justify-center gap-2">
    {code.split("").map((d, i) => (
      <motion.span
        key={i}
        initial={typed ? { opacity: 0, scale: 0.6 } : { opacity: 1 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: typed ? delay + i * 0.35 : 0 }}
        className="flex h-12 w-10 items-center justify-center rounded-lg border-2 border-blue-600 bg-blue-50 text-2xl font-bold text-blue-700"
      >
        {d}
      </motion.span>
    ))}
  </div>
);

const Timer = ({ from, to }: { from: number; to: number }) => {
  const [m, setM] = useState(from);
  useEffect(() => {
    const id = setInterval(() => setM((v) => (v < to ? v + 1 : v)), 2400 / Math.max(1, to - from));
    return () => clearInterval(id);
  }, [from, to]);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return <span className="tabular-nums">{h}h {mm}m</span>;
};

/* ───────── car partner scenes ───────── */

const carScenes: Scene[] = [
  {
    title: "Search near where you're going",
    caption: "Type a place. Spaces near it show up on the map with their price.",
    Screen: () => (
      <div>
        <Bar><span>Find parking</span><Search className="h-3.5 w-3.5" /></Bar>
        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2 rounded-xl border-2 border-blue-600 px-3 py-2.5 text-sm text-slate-800">
            <MapPin className="h-4 w-4 text-slate-400" />
            <Typing text="Ameerpet" />
          </div>
          <div className="relative h-36 overflow-hidden rounded-xl bg-slate-100">
            <div className="absolute left-0 right-0 top-1/2 h-2 bg-white" />
            <div className="absolute bottom-0 top-0 left-1/3 w-2 bg-white" />
            {[["22%", "30%", 0.9], ["58%", "62%", 1.1], ["74%", "24%", 1.3]].map(([l, t, d]) => (
              <motion.span
                key={String(l)}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: d as number, type: "spring" }}
                style={{ left: l as string, top: t as string }}
                className="absolute flex h-6 items-center rounded-full bg-blue-600 px-2 text-[10px] font-bold text-white shadow"
              >
                ₹30
              </motion.span>
            ))}
          </div>
          <Fade delay={1.6} className="rounded-xl border border-slate-200 p-3">
            <p className="text-sm font-semibold text-slate-800">Lane 4 house gate</p>
            <p className="text-[11px] text-slate-500">400 m away · ₹30/hr · ★ 4.7</p>
          </Fade>
        </div>
      </div>
    ),
  },
  {
    title: "Send a booking request",
    caption: "Pick your time and send the request. The space partner gets an alert and accepts.",
    Screen: () => (
      <div>
        <Bar><span>Lane 4 house gate</span><span>₹30/hr</span></Bar>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-100 p-2"><p className="text-slate-500">From</p><p className="font-semibold text-slate-800">6:00 pm</p></div>
            <div className="rounded-lg bg-slate-100 p-2"><p className="text-slate-500">To</p><p className="font-semibold text-slate-800">7:30 pm</p></div>
          </div>
          <p className="text-[11px] text-slate-500">Estimate ₹45 · you pay only for the time you park</p>
          <BigButton delay={0.6}>Send request</BigButton>
          <Fade delay={1.2} className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-2 w-2 rounded-full bg-amber-500" />
            Waiting for space partner to confirm
          </Fade>
          <Fade delay={2.6} className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            <Check className="h-4 w-4" /> Accepted
          </Fade>
        </div>
      </div>
    ),
  },
  {
    title: "Get your arrival code",
    caption: "A 4-digit code appears. Call or get directions. Nothing is charged yet.",
    Screen: () => (
      <div>
        <Bar><span>My Bookings · Now</span><span className="text-emerald-600">Accepted</span></Bar>
        <div className="p-4 space-y-4 text-center">
          <p className="text-xs text-slate-500">Show this code when you arrive</p>
          <Digits code="4821" typed delay={0.2} />
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700"><Phone className="h-3.5 w-3.5" /> Call</div>
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700"><MapPin className="h-3.5 w-3.5" /> Directions</div>
          </div>
        </div>
      </div>
    ),
  },
  {
    title: "Arrive and park",
    caption: "The space partner types your code. Only then does the timer start.",
    Screen: () => (
      <div>
        <Bar><span>Parked</span><span className="text-blue-600">Timer running</span></Bar>
        <div className="p-4 space-y-3">
          <div className="relative h-24 overflow-hidden rounded-xl bg-slate-700">
            <span className="absolute inset-y-0 left-[18%] w-1 bg-amber-300" />
            <span className="absolute inset-y-0 right-[18%] w-1 bg-amber-300" />
            <motion.div initial={{ x: "-110%" }} animate={{ x: "0%" }} transition={{ duration: 1.4, ease: "easeOut" }} className="absolute bottom-2 left-[22%] w-[56%]">
              <RetroSedan className="w-full" />
            </motion.div>
          </div>
          <div className="rounded-xl bg-blue-50 p-3 text-center">
            <p className="text-2xl font-bold text-blue-700"><Timer from={0} to={70} /></p>
            <p className="text-[11px] text-slate-500">So far ₹45</p>
          </div>
          <p className="text-center text-[11px] text-slate-500">Your leaving code: <b className="text-slate-800">7305</b></p>
        </div>
      </div>
    ),
  },
  {
    title: "Leave and pay at the spot",
    caption: "Show the leaving code, pay the space partner by cash or UPI, then rate the space.",
    Screen: () => (
      <div>
        <Bar><span>Done</span><span>1h 10m</span></Bar>
        <div className="p-4 space-y-3 text-center">
          <p className="text-xs text-slate-500">Pay the space partner</p>
          <p className="text-4xl font-bold text-slate-900">₹45</p>
          <p className="text-[11px] text-slate-500">Cash or UPI at the location</p>
          <Fade delay={1} className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Rate the space</p>
            <div className="flex justify-center gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.3 + i * 0.15 }}>
                  <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
                </motion.span>
              ))}
            </div>
          </Fade>
        </div>
      </div>
    ),
  },
];

/* ───────── space partner scenes ───────── */

const spaceScenes: Scene[] = [
  {
    title: "List your space",
    caption: "Add the address, a photo, and a price per hour. Or list it free. Listing costs nothing.",
    Screen: () => (
      <div>
        <Bar><span>List a space</span><span>Free to list</span></Bar>
        <div className="p-4 space-y-2.5">
          <div className="flex h-20 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="w-24">
              <RetroBike className="w-full" />
            </motion.div>
            <Camera className="ml-2 h-4 w-4 text-slate-400" />
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-800"><Typing text="Gate parking, Lane 4" delay={0.3} /></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border-2 border-blue-600 bg-blue-50 py-2 text-center font-semibold text-blue-700">Paid</div>
            <div className="rounded-lg border border-slate-200 py-2 text-center text-slate-500">Free</div>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-800">₹ <Typing text="30" delay={1.8} /> per hour</div>
          <BigButton delay={2.6}>Publish listing</BigButton>
        </div>
      </div>
    ),
  },
  {
    title: "Accept a request",
    caption: "You get an alert with the person's name, time and rating. Accept or decline.",
    Screen: () => (
      <div>
        <Bar><span>My Spaces · Requests</span><span className="text-amber-600">1 new</span></Bar>
        <div className="p-4 space-y-3">
          <Fade className="rounded-xl border border-slate-200 p-3">
            <p className="text-sm font-semibold text-slate-800">Ravi K.</p>
            <p className="text-[11px] text-slate-500">Today 6:00 – 7:30 pm · ★ 4.8 car partner</p>
          </Fade>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200 py-3 text-center text-sm font-semibold text-slate-600">Decline</div>
            <BigButton tone="green" delay={1.2}>Accept</BigButton>
          </div>
          <Fade delay={1.8} className="rounded-xl bg-emerald-50 p-3 text-center text-xs font-semibold text-emerald-800">
            Accepted. Ravi now sees your number and directions.
          </Fade>
        </div>
      </div>
    ),
  },
  {
    title: "Enter the code when they arrive",
    caption: "Ask for the 4-digit code and type it in. This proves they're really there.",
    Screen: () => (
      <div>
        <Bar><span>My Spaces · Now</span><span>Arriving</span></Bar>
        <div className="p-4 space-y-4 text-center">
          <p className="text-xs text-slate-500">Enter code to start</p>
          <Digits code="4821" typed delay={0.4} />
          <BigButton delay={2.2}>Start parking</BigButton>
        </div>
      </div>
    ),
  },
  {
    title: "Their car is parked",
    caption: "The timer runs on our server. When they leave, enter their leaving code.",
    Screen: () => (
      <div>
        <Bar><span>My Spaces · Now</span><span className="text-blue-600">Parked</span></Bar>
        <div className="p-4 space-y-3">
          <div className="rounded-xl bg-blue-50 p-3 text-center">
            <p className="text-2xl font-bold text-blue-700"><Timer from={40} to={70} /></p>
            <p className="text-[11px] text-slate-500">Billed in 30-minute steps</p>
          </div>
          <div className="space-y-2 text-center">
            <p className="text-xs text-slate-500">Enter code to finish</p>
            <Digits code="7305" typed delay={1.2} />
          </div>
        </div>
      </div>
    ),
  },
  {
    title: "Collect your money",
    caption: "Collect the amount shown by cash or UPI and tap Got the money. Then rate the car partner.",
    Screen: () => (
      <div>
        <Bar><span>Collect</span><span>1h 10m</span></Bar>
        <div className="p-4 space-y-3 text-center">
          <p className="text-xs text-slate-500">Collect from Ravi</p>
          <p className="text-4xl font-bold text-slate-900">₹45</p>
          <BigButton tone="green" delay={0.9}>
            <span className="inline-flex items-center gap-1.5"><Banknote className="h-4 w-4" /> Got the money</span>
          </BigButton>
          <Fade delay={1.5} className="rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
            Your slot is free again for the next booking.
          </Fade>
        </div>
      </div>
    ),
  },
];

const tracks: Record<Track, { label: string; scenes: Scene[] }> = {
  car: { label: "Find parking", scenes: carScenes },
  space: { label: "Earn from your space", scenes: spaceScenes },
};

export const Explainer = () => {
  const reduce = useReducedMotion();
  const [track, setTrack] = useState<Track>("car");
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const scenes = tracks[track].scenes;
  const scene = scenes[i];

  // Start playing the first time the player scrolls into view (not for reduced motion)
  useEffect(() => {
    if (reduce || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPlaying(true);
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduce]);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (i < scenes.length - 1) setI(i + 1);
      else {
        setPlaying(false);
        setFinished(true);
      }
    }, SCENE_MS);
    return () => clearTimeout(id);
  }, [playing, i, scenes.length]);

  const pick = (t: Track) => {
    setTrack(t);
    setI(0);
    setFinished(false);
    setPlaying(!reduce);
  };

  const toggle = () => {
    if (finished) {
      setI(0);
      setFinished(false);
      setPlaying(true);
    } else setPlaying((p) => !p);
  };

  return (
    <div ref={ref} className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
      <div className="min-w-0 space-y-6">
        <div role="tablist" aria-label="Choose a side" className="inline-flex rounded-full border-2 border-border bg-card p-1">
          {(Object.keys(tracks) as Track[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={track === t}
              onClick={() => pick(t)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                track === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tracks[t].label}
            </button>
          ))}
        </div>

        <ol className="space-y-1">
          {scenes.map((s, n) => (
            <li key={s.title}>
              <button
                onClick={() => {
                  setI(n);
                  setFinished(false);
                }}
                aria-current={n === i ? "step" : undefined}
                className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  n === i ? "bg-secondary" : "hover:bg-muted"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    n === i ? "bg-primary text-primary-foreground" : n < i ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {n + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block font-semibold ${n === i ? "text-foreground" : "text-muted-foreground"}`}>{s.title}</span>
                  {n === i && <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{s.caption}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      {/* phone */}
      <div className="mx-auto w-[17.5rem]">
        <div className="rounded-[2.4rem] border-[10px] border-slate-900 bg-white shadow-2xl">
          <div className="mx-auto mt-2 mb-2 h-1.5 w-16 rounded-full bg-slate-200" />
          <div className="relative h-[23rem] overflow-hidden rounded-b-[1.7rem]">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${track}-${i}`}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.3 }}
                className="absolute inset-0"
              >
                <scene.Screen />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* progress + controls */}
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={toggle}
            aria-label={finished ? "Play again" : playing ? "Pause" : "Play"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {finished ? <RotateCcw className="h-4 w-4" /> : playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {scenes.map((_, n) => (
              <span key={n} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                {n < i || (finished && n === i) ? (
                  <span className="block h-full w-full bg-primary" />
                ) : n === i ? (
                  <motion.span
                    key={`${track}-${i}-${playing}`}
                    className="block h-full bg-primary"
                    initial={{ width: "0%" }}
                    animate={{ width: playing ? "100%" : "0%" }}
                    transition={{ duration: playing ? SCENE_MS / 1000 : 0, ease: "linear" }}
                  />
                ) : null}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
