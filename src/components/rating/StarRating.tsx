import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

const LABELS = ["", "Poor", "Okay", "Good", "Very good", "Excellent"];

/** 1–5 stars. Tappable when onChange is given, otherwise display only. */
export const StarRating = ({
  value, onChange, size = "md", label,
}: { value: number; onChange?: (v: number) => void; size?: "sm" | "md" | "lg"; label?: string }) => {
  const px = size === "lg" ? "h-9 w-9" : size === "sm" ? "h-4 w-4" : "h-7 w-7";
  if (!onChange) {
    return (
      <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} className={cn(px, n <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} />
        ))}
      </span>
    );
  }
  return (
    <div role="radiogroup" aria-label={label ?? "Rating"} className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}, ${LABELS[n]}`}
          onClick={() => onChange(n)}
          className="rounded-md p-0.5 transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Star className={cn(px, n <= value ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
        </button>
      ))}
    </div>
  );
};

export const ratingWord = (n: number) => LABELS[n] ?? "";
