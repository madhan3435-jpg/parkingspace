import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { Loader2 } from "lucide-react";
import { StarRating, ratingWord } from "./StarRating";

/** "Rate the app": stars + optional feedback. Rating again replaces the old one. */
export const RateAppDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    rpc("get_my_app_rating").then(({ data }: { data: number | null }) => setStars(data ?? 0), () => undefined);
  }, [open]);

  const save = async () => {
    setSaving(true);
    const { error } = await rpc("rate_app", { _stars: stars, _comment: comment || null });
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't send", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Thank you!", description: "Your feedback helps us improve TheParkingSpace." });
    setComment("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Rate TheParkingSpace</DialogTitle>
          <DialogDescription>How has the app been for you?</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-1 py-2">
          <StarRating value={stars} onChange={setStars} size="lg" label="Rate the app" />
          <span className="h-5 text-sm text-muted-foreground">{ratingWord(stars)}</span>
        </div>
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={stars && stars <= 3 ? "What should we fix?" : "What do you like? (optional)"}
          maxLength={1000}
          rows={3}
        />
        <Button className="h-11 w-full rounded-xl" disabled={!stars || saving} onClick={save}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send rating
        </Button>
      </DialogContent>
    </Dialog>
  );
};
