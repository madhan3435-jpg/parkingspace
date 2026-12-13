import { useState } from "react";
import { Link } from "react-router-dom";
import { Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useParkingCounts, plural } from "@/lib/counts";

// A simple drawn map (not Google Maps): south-east India, 400 x 300.
// Cities are placed from their real position; nothing else is located.
const W = 400, H = 300;
const xOf = (lng: number) => ((lng - 76.3) / (82.5 - 76.3)) * W;
const yOf = (lat: number) => ((18.6 - lat) / (18.6 - 11.2)) * H;
const CITY_AT: Record<string, { lat: number; lng: number }> = {
  hyderabad: { lat: 17.39, lng: 78.49 },
  chennai: { lat: 13.08, lng: 80.27 },
  bengaluru: { lat: 12.97, lng: 77.59 },
};
// The east coast, roughly, so the picture reads as a map
const COAST: [number, number][] = [
  [79.8, 11.2], [79.85, 12.0], [80.3, 13.1], [80.15, 14.0], [80.05, 15.0], [80.3, 15.8], [81.0, 16.2], [82.3, 16.8], [82.5, 17.0],
];
const seaPath = `M ${COAST.map(([lng, lat]) => `${xOf(lng).toFixed(0)} ${yOf(lat).toFixed(0)}`).join(" L ")} L ${W} ${H} Z`;

/**
 * The map people see before they sign up: one circle per city with a real
 * number, and no pins. Tapping it asks them to sign up. The numbers come from
 * the database, which gives visitors counts only, never names or locations.
 */
export const LockedMap = ({ className = "" }: { className?: string }) => {
  const { counts, loading } = useParkingCounts();
  const [asked, setAsked] = useState<string | null>(null);

  const cities = counts
    .map((c) => ({ ...c, total: c.private_spaces + c.public_places, at: CITY_AT[c.city.toLowerCase()] }))
    .filter((c) => c.at);
  const others = counts.filter((c) => !CITY_AT[c.city.toLowerCase()] && c.private_spaces + c.public_places > 0);
  if (!loading && cities.length === 0) return null;

  return (
    <div className={`relative overflow-hidden rounded-3xl border border-white/15 bg-[#0F1A2E] text-white ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="group" aria-label="Map of cities with the number of parking places. Locations are shown after sign-up.">
        <rect width={W} height={H} fill="#13213B" />
        <path d={seaPath} fill="#0B1424" />
        <text x={xOf(81.4)} y={yOf(13.6)} textAnchor="middle" fontSize="9" fill="#ffffff" opacity="0.35" fontStyle="italic">Bay of Bengal</text>
        {/* faint lines between the cities, like roads */}
        {cities.map((a, i) => cities.slice(i + 1).map((b) => (
          <line key={`${a.city}-${b.city}`} x1={xOf(a.at.lng)} y1={yOf(a.at.lat)} x2={xOf(b.at.lng)} y2={yOf(b.at.lat)}
            stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1.5" strokeDasharray="4 5" />
        )))}
        {cities.map((c) => {
          const x = xOf(c.at.lng), y = yOf(c.at.lat);
          const r = 20 + Math.min(14, Math.sqrt(c.total) * 1.7);
          return (
            <g
              key={c.city}
              role="button"
              tabIndex={0}
              aria-label={`${c.city}: ${plural(c.total, "parking place", "parking places")}. Sign up to see where they are.`}
              onClick={() => setAsked(c.city)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAsked(c.city); } }}
              className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-white"
            >
              <circle cx={x} cy={y} r={r + 7} fill="#FFB547" opacity="0.18" />
              <circle cx={x} cy={y} r={r} fill={c.total > 0 ? "#FFB547" : "#13213B"} stroke="#FFB547" strokeWidth="2" />
              <text x={x} y={y + 6} textAnchor="middle" fontSize={c.total > 0 ? 17 : 10} fontWeight="800" fill={c.total > 0 ? "#0F1A2E" : "#FFB547"}>
                {c.total > 0 ? c.total.toLocaleString("en-IN") : "Soon"}
              </text>
              <text x={x} y={y + r + 16} textAnchor="middle" fontSize="12" fontWeight="700" fill="#ffffff">{c.city}</text>
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
        <p className="flex items-center gap-2 text-xs text-white/75">
          <Lock className="h-3.5 w-3.5 shrink-0 text-[#FFB547]" />
          The numbers separate private TPS-listed spaces and public parking locations. Public parking charges may apply and are paid to the operator; private spaces offer 30-day passes.
        </p>
        <Button asChild size="sm" className="h-9 shrink-0 rounded-full bg-[#FFB547] px-4 font-semibold text-[#0F1A2E] hover:bg-[#FFB547]/90">
          <Link to="/signup">Sign up free</Link>
        </Button>
      </div>
      {others.length > 0 && (
        <p className="border-t border-white/10 px-4 py-2 text-xs text-white/60">
          Also: {others.map((c) => `${c.city} (${c.private_spaces + c.public_places})`).join(", ")}
        </p>
      )}

      {asked && (() => {
        const c = cities.find((x) => x.city === asked);
        if (!c) return null;
        return (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0F1A2E]/80 p-4" role="dialog" aria-label={`Parking in ${c.city}`}>
            <div className="relative w-full max-w-xs rounded-2xl bg-white p-5 text-[#0F1A2E] shadow-xl">
              <button type="button" onClick={() => setAsked(null)} aria-label="Close" className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-[#0F1A2E]/60">
                <X className="h-4 w-4" />
              </button>
              <p className="pr-6 text-lg font-bold">
                {c.total > 0 ? `Parking options in ${c.city}` : `${c.city} is coming soon`}
              </p>
              <p className="mt-1 text-sm text-[#0F1A2E]/70">
                {c.total > 0
                  ? [c.private_spaces > 0 ? plural(c.private_spaces, "private parking space with a 30-day pass", "private parking spaces with a 30-day pass") : null,
                     c.public_places > 0 ? `${plural(c.public_places, "public parking location", "public parking locations")} · charges may apply` : null].filter(Boolean).join(" and ") + ". "
                  : ""}
                Sign up free to see where they are.
              </p>
              <div className="mt-4 flex gap-2">
                <Button asChild className="h-11 flex-1 rounded-full bg-[#FFB547] font-semibold text-[#0F1A2E] hover:bg-[#FFB547]/90">
                  <Link to="/signup">Sign up free</Link>
                </Button>
                <Button asChild variant="outline" className="h-11 rounded-full border-[#0F1A2E]/20 bg-transparent px-5 text-[#0F1A2E] hover:bg-[#0F1A2E]/5">
                  <Link to="/login">Log in</Link>
                </Button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default LockedMap;
