import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, SlidersHorizontal } from "lucide-react";
import { NOTE_MAX, detailLabels, type CarSize, type PhoneVisibility, type SpaceKind } from "@/lib/spaceDetails";
import { SpaceDetailFields, checkSpaceDetails, spaceDetailColumns, type SpaceDetailDraft } from "./SpaceDetailFields";

export interface DetailSpace {
  id: string;
  name: string;
  description?: string | null;
  car_capacity?: number | null;
  bike_capacity?: number | null;
  is_covered?: boolean | null;
  space_kind?: string | null;
  max_car_size?: string | null;
  phone_visibility?: string | null;
}

/** A bike-only space is not asked about car size */
export const spaceTakesCars = (s: { car_capacity?: number | null; bike_capacity?: number | null }) =>
  (s.car_capacity ?? 0) > 0 || !((s.bike_capacity ?? 0) > 0);

/** true when the Space Provider still has to answer the questions */
export const detailsMissing = (s: DetailSpace) => !s.space_kind || (s.space_kind === "residential" && (spaceTakesCars(s) && !s.max_car_size));

/** One line for My Spaces: "Residential · Covered · Fits up to Sedan · Number: after you accept" */
export const detailsLine = (s: DetailSpace) =>
  [...detailLabels(s, { cars: spaceTakesCars(s) }),
   s.phone_visibility === "all" ? "Number: everyone logged in" : "Number: after you accept"].join(" · ");

const toDraft = (s: DetailSpace): SpaceDetailDraft => ({
  kind: (s.space_kind as SpaceKind) || "",
  // Not answered yet on a space listed before these questions existed
  covered: s.space_kind ? !!s.is_covered : s.is_covered ? true : null,
  maxCarSize: (s.max_car_size as CarSize) || "",
  phoneVisibility: (s.phone_visibility as PhoneVisibility) === "all" ? "all" : "after_accept",
});

/**
 * My Spaces: the kind of space, covered or not, the biggest car that fits,
 * a short note, and who sees the number. The button stands out until the
 * questions are answered.
 */
export const SpaceDetails = ({ space, onSaved }: { space: DetailSpace; onSaved: () => void }) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SpaceDetailDraft>(toDraft(space));
  const [note, setNote] = useState(space.description ?? "");
  const [saving, setSaving] = useState(false);
  const takesCars = spaceTakesCars(space);
  const missing = detailsMissing(space);

  const save = async () => {
    const problem = checkSpaceDetails(draft, takesCars);
    if (problem) {
      toast({ title: "One more answer needed", description: problem, variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("parking_spaces")
      .update({ ...spaceDetailColumns(draft, takesCars), description: note.trim() || null } as never)
      .eq("id", space.id);
    setSaving(false);
    if (error) {
      toast({ title: "Details not saved", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Details saved", description: "Space Seekers see them on your space." });
    setOpen(false);
    onSaved();
  };

  return (
    <>
      <Button
        size="sm"
        variant={missing ? "default" : "outline"}
        className="h-9 shrink-0"
        onClick={() => { setDraft(toDraft(space)); setNote(space.description ?? ""); setOpen(true); }}
      >
        <SlidersHorizontal className="mr-1.5 h-4 w-4" />
        {missing ? "Add details" : "Details"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Details of {space.name}</DialogTitle>
            <DialogDescription>
              These help a Space Seeker decide before asking for a pass.
            </DialogDescription>
          </DialogHeader>

          <SpaceDetailFields value={draft} onChange={setDraft} takesCars={takesCars} idPrefix={`sd-${space.id}`} />

          <div className="space-y-2">
            <Label htmlFor={`sd-note-${space.id}`} className="text-sm font-semibold">Anything else to tell Space Seekers? (optional)</Label>
            <Textarea
              id={`sd-note-${space.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
              maxLength={NOTE_MAX}
              rows={3}
              placeholder="For example: gate closes at 11 pm, narrow lane, security guard at night."
            />
            <p className="text-right text-xs text-muted-foreground">{note.length}/{NOTE_MAX}</p>
          </div>

          <Button className="h-11 w-full" onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save details
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SpaceDetails;
