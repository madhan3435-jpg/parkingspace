import { Banknote, CreditCard, Smartphone, Wallet, CheckCircle2 } from "lucide-react";

/**
 * How the Space Seeker pays. Today: at the location (cash or UPI to the Space Provider).
 * Online options are shown as "Coming soon" until Razorpay is set up (needs business KYC).
 */
const ONLINE_METHODS = [
  { label: "UPI in app", hint: "GPay, PhonePe, Paytm", icon: Smartphone },
  { label: "Card", hint: "Debit or credit", icon: CreditCard },
  { label: "Wallet", hint: "Paytm, Amazon Pay", icon: Wallet },
];

export const PaymentMethods = ({ free = false }: { free?: boolean }) => {
  if (free) return null;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium mb-2">Payment method</legend>

      {/* Available now: always selected */}
      <div className="flex items-start gap-3 rounded-lg border-2 border-primary bg-primary/5 p-3" aria-current="true">
        <Banknote className="h-5 w-5 text-primary shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">Pay at location</p>
          <p className="text-xs text-muted-foreground">Cash or UPI to the Space Provider after you park</p>
        </div>
        <CheckCircle2 className="h-5 w-5 text-primary shrink-0" aria-label="Selected" />
      </div>

      {/* Coming soon: visible but not selectable */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {ONLINE_METHODS.map(({ label, hint, icon: Icon }) => (
          <div
            key={label}
            aria-disabled="true"
            className="flex items-center gap-2.5 rounded-lg border border-dashed p-2.5 text-muted-foreground opacity-70 cursor-not-allowed select-none"
          >
            <Icon className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-foreground/80">{label}</p>
              <p className="text-[11px] truncate">{hint}</p>
            </div>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">Coming soon</span>
          </div>
        ))}
      </div>
    </fieldset>
  );
};
