import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { Loader2 } from "lucide-react";
import { StarRating, ratingWord } from "./StarRating";

/**
 * Rate the other person after a finished booking.
 * Space Seeker → rates the space. Space Provider → rates the Space Seeker.
 */
export const RateBooking = ({
  bookingId, title, given, onRated,
}: { bookingId: string; title: string; given?: number | null; onRated?: (stars: number) => void }) => {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<number | null>(given ?? null);

  if (done) {
    return (
      <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        You rated <StarRating value={done} size="sm" />
      </div>
    );
  }

  const save = async () => {
    setSaving(true);
    const { error } = await rpc("rate_booking", { _booking_id: bookingId, _stars: stars, _comment: comment || null });
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save your rating", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Thanks for rating!" });
    setDone(stars);
    onRated?.(stars);
  };

  return (
    <div className="space-y-3 text-center" onClick={(e) => e.stopPropagation()}>
      <p className="text-sm font-medium">{title}</p>
      <div className="flex flex-col items-center gap-1">
        <StarRating value={stars} onChange={setStars} label={title} />
        <span className="h-4 text-xs text-muted-foreground">{ratingWord(stars)}</span>
      </div>
      {stars > 0 && (
        <>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Anything to add? (optional)"
            maxLength={500}
            rows={2}
            className="text-sm"
          />
          <Button size="sm" className="h-10 w-full rounded-xl" onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit rating
          </Button>
        </>
      )}
    </div>
  );
};
