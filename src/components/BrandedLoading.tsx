import { BrandMark } from "@/components/Brand";
import { Loader2 } from "lucide-react";

export const BrandedLoading = ({ label = "Loading TheParkingSpace..." }: { label?: string }) => (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-[45vh] w-full flex-col items-center justify-center gap-4 px-4 text-center"
  >
    <BrandMark size="lg" />
    <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
    <p className="text-sm font-medium text-muted-foreground">{label}</p>
    <span className="sr-only">Please wait</span>
  </div>
);
