import { useState } from "react";
import { Slider } from "@/components/ui/slider";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const Row = ({
  id,
  label,
  value,
  shown,
  min,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) => (
  <div className="space-y-3">
    <div className="flex items-baseline justify-between gap-4">
      <label id={id} className="text-sm font-medium text-foreground">{label}</label>
      <span className="text-lg font-bold tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider aria-labelledby={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} />
  </div>
);

export const EarningsCalculator = () => {
  const [price, setPrice] = useState(2500);
  const [spaces, setSpaces] = useState(1);
  const monthly = price * spaces;

  return (
    <div className="grid gap-8 rounded-[2rem] border border-border bg-card p-6 sm:p-8 md:grid-cols-[1.2fr_1fr] md:items-center">
      <div className="space-y-7">
        <Row id="calc-price" label="Your price for 30 days" value={price} shown={inr(price)} min={500} max={6000} step={100} onChange={setPrice} />
        <Row id="calc-spaces" label="Vehicles with a monthly pass" value={spaces} shown={`${spaces}`} min={1} max={10} step={1} onChange={setSpaces} />
      </div>
      <div className="rounded-2xl bg-[#0F1A2E] p-7 text-white">
        <p className="text-sm text-white/70">In this example you would collect</p>
        <p className="mt-1 text-5xl font-extrabold tabular-nums tracking-tight text-[#FFB547]" aria-live="polite">{inr(monthly)}</p>
        <p className="text-sm text-white/70">every 30 days</p>
        <p className="mt-5 border-t border-white/15 pt-4 text-xs leading-relaxed text-white/60">
          This is an example, not a promise. What you earn depends on your area and how many people take a pass. Listing is free, and there is no platform fee right now.
        </p>
      </div>
    </div>
  );
};
