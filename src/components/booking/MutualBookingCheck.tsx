import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

type Props = {
  bookingId: string;
  role: "seeker" | "provider";
  seekerChecked: boolean;
  providerChecked: boolean;
  onChanged: () => void;
};

export const MutualBookingCheck = ({ bookingId, role, seekerChecked, providerChecked, onChanged }: Props) => {
  const [busy, setBusy] = useState(false);
  const ownChecked = role === "seeker" ? seekerChecked : providerChecked;
  const bothChecked = seekerChecked && providerChecked;
  const confirm = async () => {
    setBusy(true);
    const { data, error } = await rpc("confirm_booking_self_check", { _booking_id: bookingId });
    setBusy(false);
    if (error) {
      toast({ title: "Couldn't confirm", description: error.message, variant: "destructive" });
      return;
    }
    const result = data as { both_confirmed?: boolean } | null;
    toast({ title: result?.both_confirmed ? "Both checks confirmed" : "Your check is confirmed", description: result?.both_confirmed ? "The arrival OTP is now available." : "Waiting for the other party to confirm." });
    onChanged();
  };
  if (bothChecked) return null;
  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-sm"><ShieldCheck className="h-4 w-4 text-primary" />Verify before parking</div>
        <p className="text-xs text-muted-foreground">
          {role === "seeker"
            ? "Check the Space Provider's name, building/location and parking details. Make sure they match your booking before parking."
            : "Check the Space Seeker's name and verify the vehicle number, vehicle type and vehicle details before allowing parking."}
          {" "}Do not proceed if anything does not match.
        </p>
        <div className="space-y-1 text-xs">
          <p className={seekerChecked ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>{seekerChecked ? "✓" : "○"} Space Seeker checked vehicle details</p>
          <p className={providerChecked ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>{providerChecked ? "✓" : "○"} Space Provider checked parking details</p>
        </div>
        {ownChecked ? <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />Your check is confirmed. Waiting for the other party.</p> : <Button className="w-full" onClick={confirm} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}I have checked</Button>}
      </CardContent>
    </Card>
  );
};
