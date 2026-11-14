import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Camera, Images, Loader2, X } from "lucide-react";

const BUCKET = "parking-images";
const MAX_SIDE = 1600; // px — phone photos are shrunk to this before upload
const QUALITY = 0.82;

/** Resizes an image in the browser and returns a JPEG blob (keeps uploads small and fast). */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", QUALITY));
}

/** Storage path from a public URL, used to delete a removed photo. */
function pathFromUrl(url: string) {
  const marker = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  return i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

interface Props {
  userId: string;
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
}

export const ImageUploader = ({ userId, value, onChange, max = 5 }: Props) => {
  const { toast } = useToast();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = max - value.length;
    const picked = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (files.length > room) {
      toast({ title: `Up to ${max} photos`, description: `Only the first ${room} were added.` });
    }
    setUploading(picked.length);

    const uploaded: string[] = [];
    for (const file of picked) {
      try {
        const blob = await shrink(file);
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
          contentType: "image/jpeg",
          cacheControl: "31536000",
        });
        if (error) throw error;
        uploaded.push(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
      } catch (e) {
        toast({
          title: "A photo couldn't be uploaded",
          description: (e as Error)?.message || "Please try a different photo.",
          variant: "destructive",
        });
      }
      setUploading((n) => n - 1);
    }
    if (uploaded.length) onChange([...value, ...uploaded]);
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  };

  const remove = async (url: string) => {
    onChange(value.filter((u) => u !== url));
    const path = pathFromUrl(url);
    if (path) await supabase.storage.from(BUCKET).remove([path]);
  };

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {value.map((url, i) => (
            <div key={url} className="relative aspect-square rounded-lg overflow-hidden border bg-muted">
              <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              {i === 0 && (
                <span className="absolute bottom-1 left-1 text-[10px] font-medium bg-background/90 rounded px-1.5 py-0.5">Cover</span>
              )}
              <button
                type="button"
                onClick={() => remove(url)}
                className="absolute top-1 right-1 h-6 w-6 rounded-full bg-background/90 flex items-center justify-center shadow"
                aria-label={`Remove photo ${i + 1}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {value.length < max && (
        <>
          {/* capture opens the phone camera; on a laptop it opens the file picker */}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          {uploading > 0 ? (
            <div className="flex h-20 w-full items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground" role="status">
              <Loader2 className="h-5 w-5 animate-spin" />
              Uploading {uploading} photo{uploading > 1 ? "s" : ""}…
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-20 flex-col gap-1 rounded-xl border-dashed"
                onClick={() => cameraRef.current?.click()}
              >
                <Camera className="h-5 w-5" />
                <span className="text-xs">Take a photo</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-20 flex-col gap-1 rounded-xl border-dashed"
                onClick={() => galleryRef.current?.click()}
              >
                <Images className="h-5 w-5" />
                <span className="text-xs">Choose from gallery</span>
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {value.length} of {max} photos. Show the parking spot itself and the way in. Avoid faces and other people’s number plates.
          </p>
        </>
      )}
    </div>
  );
};

export default ImageUploader;
