import { useEffect, useState } from "react";
import { Slider } from "@/components/ui/slider";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export type CalcVehicle = "car" | "bike";
export interface CalcValue { price: number; spaces: number; vehicle: CalcVehicle }

// Starting examples only. The person sets their own price.
const START_PRICE: Record<CalcVehicle, number> = { car: 2500, bike: 800 };
const PRICE_MIN = 300, PRICE_MAX = 10000;

interface Props {
  /** Tighter layout for the home screen card */
  compact?: boolean;
  /** Told every time a value changes (used to carry the price into the listing form) */
  onChange?: (value: CalcValue) => void;
}

/**
 * "What could your space earn?" The same calculator on the business page and
 * on the home screen. It multiplies the person's own price; it promises nothing.
 */
export const EarningsCalculator = ({ compact = false, onChange }: Props) => {
  const [vehicle, setVehicle] = useState<CalcVehicle>("car");
  const [price, setPrice] = useState(START_PRICE.car);
  const [priceTouched, setPriceTouched] = useState(false);
  const [spaces, setSpaces] = useState(1);
  const monthly = price * spaces;

  useEffect(() => {
    onChange?.({ price, spaces, vehicle });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [price, spaces, vehicle]);

  const pickVehicle = (v: CalcVehicle) => {
    setVehicle(v);
    if (!priceTouched) setPrice(START_PRICE[v]);
  };
  const typePrice = (text: string) => {
    const n = Number(text.replace(/\D/g, ""));
    setPriceTouched(true);
    setPrice(Math.min(PRICE_MAX, n || 0));
  };

  return (
    <div className={compact
      ? "grid gap-5 md:grid-cols-[1.2fr_1fr] md:items-center"
      : "grid gap-8 rounded-[2rem] border border-border bg-card p-6 sm:p-8 md:grid-cols-[1.2fr_1fr] md:items-center"}>
      <div className={compact ? "space-y-5" : "space-y-7"}>
        <div className="space-y-2">
          <p id="calc-vehicle" className="text-sm font-medium text-foreground">The space is for a</p>
          <div role="radiogroup" aria-labelledby="calc-vehicle" className="grid grid-cols-2 gap-2">
            {(["car", "bike"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={vehicle === v}
                onClick={() => pickVehicle(v)}
                className={`h-11 rounded-xl border-2 text-sm font-semibold transition-colors ${
                  vehicle === v ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"
                }`}
              >
                {v === "car" ? "Car" : "Bike"}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="calc-price" className="text-sm font-medium text-foreground">Your price for 30 days</label>
            <div className="flex items-center rounded-xl border-2 border-border bg-background px-3 focus-within:border-primary">
              <span className="text-lg font-bold text-muted-foreground">₹</span>
              <input
                id="calc-price"
                inputMode="numeric"
                value={price ? String(price) : ""}
                onChange={(e) => typePrice(e.target.value)}
                className="h-10 w-24 bg-transparent text-right text-lg font-bold tabular-nums text-foreground outline-none"
              />
            </div>
          </div>
          <Slider
            aria-label="Your price for 30 days"
            value={[Math.max(PRICE_MIN, price)]}
            min={PRICE_MIN}
            max={PRICE_MAX}
            step={100}
            onValueChange={([v]) => { setPriceTouched(true); setPrice(v); }}
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <label id="calc-spaces" className="text-sm font-medium text-foreground">
              Number of parking spaces ({vehicle === "car" ? "cars" : "bikes"})
            </label>
            <span className="text-lg font-bold tabular-nums text-foreground">{spaces}</span>
          </div>
          <Slider aria-labelledby="calc-spaces" value={[spaces]} min={1} max={10} step={1} onValueChange={([v]) => setSpaces(v)} />
        </div>
      </div>

      <div className={`rounded-2xl bg-[#0F1A2E] text-white ${compact ? "p-5" : "p-7"}`}>
        <p className="text-sm text-white/70">Estimated collection</p>
        <p className={`mt-1 font-extrabold tabular-nums tracking-tight text-[#FFB547] ${compact ? "text-4xl" : "text-5xl"}`} aria-live="polite">{inr(monthly)}</p>
        <p className="text-sm text-white/70">per 30 days, if {spaces === 1 ? "the space has" : `all ${spaces} spaces have`} a pass</p>
        <p className="mt-3 text-sm text-white/80">
          <span className="font-bold tabular-nums text-white">{inr(monthly)} × 12 = {inr(monthly * 12)}</span>
          <span className="mt-1 block text-white/65">Illustrative total for 12 consecutive paid passes</span>
        </p>
        <p className="mt-4 border-t border-white/15 pt-4 text-xs leading-relaxed text-white/60">
          This estimate multiplies your chosen price by your spaces. Actual bookings and payments are not guaranteed. Listing is free, with no platform fee right now.
        </p>
      </div>
    </div>
  );
};
