import { Star } from "lucide-react";
import type { RatingSummary } from "@/lib/ratings";

/**
 * "★ 4.5 (3 ratings)" or "No ratings yet".
 * rating = undefined: not known (nothing is shown). null: known, and there are none.
 */
export const RatingLine = ({ rating, className = "" }: { rating?: RatingSummary | null; className?: string }) => {
  if (rating === undefined) return null;
  if (!rating || rating.total === 0) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs text-muted-foreground ${className}`}>
        <Star className="h-3.5 w-3.5 text-muted-foreground/40" aria-hidden />
        No ratings yet
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${className}`} aria-label={`Rated ${rating.average} out of 5 from ${rating.total} rating${rating.total > 1 ? "s" : ""}`}>
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
      <span className="font-semibold text-foreground">{Number(rating.average).toFixed(1)}</span>
      <span className="text-muted-foreground">({rating.total} rating{rating.total > 1 ? "s" : ""})</span>
    </span>
  );
};

export default RatingLine;
