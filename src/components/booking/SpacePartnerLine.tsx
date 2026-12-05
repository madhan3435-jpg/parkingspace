import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerifiedTick } from "@/components/VerifiedTick";
import { formatPhone } from "@/lib/spacePartner";

/** "Space Provider: Lakshmi Rao ✓ · 98765 43210" with a Call button. */
export const SpacePartnerLine = ({
  name, phone, verified, compact = false, note, details,
}: { name?: string | null; phone?: string | null; verified?: boolean; compact?: boolean; /** Shown when there is no number to show */ note?: string; details?: string | null }) => {
  if (!name && !phone) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">Space Provider</p>
        <p className="flex items-center gap-1 font-semibold leading-snug min-w-0">
          <span className="truncate">{name || "Space Provider"}</span>
          <VerifiedTick show={verified} />
        </p>
        {details && <p className="mt-1 text-xs text-muted-foreground">{details}</p>}
        {phone && <p className="text-sm tabular-nums text-muted-foreground">{formatPhone(phone)}</p>}
        {!phone && note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {phone && (
        <Button asChild size={compact ? "sm" : "default"} className={`shrink-0 rounded-lg ${compact ? "h-9" : "h-10"}`}>
          <a href={`tel:${phone}`} onClick={(e) => e.stopPropagation()}><Phone className="mr-1.5 h-4 w-4" />Call</a>
        </Button>
      )}
    </div>
  );
};
