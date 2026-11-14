import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ImageUploader } from "@/components/ImageUploader";
import { Camera } from "lucide-react";

interface Props {
  space: { id: string; name: string; images?: string[] | null };
  userId: string;
  onSaved: () => void;
}

/**
 * My Spaces: add or change the photos of a space. A space with no photo is
 * not shown in search, so the button stands out until one is added.
 * Each change is saved straight away.
 */
export const SpacePhotos = ({ space, userId, onSaved }: Props) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [images, setImages] = useState<string[]>(space.images ?? []);
  const none = (space.images ?? []).length === 0;

  const save = async (next: string[]) => {
    const before = images;
    setImages(next);
    const { error } = await supabase.from("parking_spaces").update({ images: next } as never).eq("id", space.id);
    if (error) {
      setImages(before);
      toast({ title: "Photos not saved", description: error.message, variant: "destructive" });
      return;
    }
    if (next.length === 0) {
      toast({ title: "No photo now", description: "Your space is hidden from search until you add one." });
    } else if (before.length === 0) {
      toast({ title: "Photo added", description: "Your space can be shown in search again." });
    }
    onSaved();
  };

  return (
    <>
      <Button
        size="sm"
        variant={none ? "default" : "outline"}
        className="h-9 shrink-0"
        onClick={() => { setImages(space.images ?? []); setOpen(true); }}
      >
        <Camera className="mr-1.5 h-4 w-4" />
        {none ? "Add photo" : `Photos (${(space.images ?? []).length})`}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Photos of {space.name}</DialogTitle>
            <DialogDescription>
              At least one photo is needed for your space to be shown in search. The first photo is the cover.
            </DialogDescription>
          </DialogHeader>
          <ImageUploader userId={userId} value={images} onChange={save} />
          <Button className="h-11 w-full" onClick={() => setOpen(false)}>Done</Button>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SpacePhotos;
