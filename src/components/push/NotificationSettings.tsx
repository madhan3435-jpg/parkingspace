import { useEffect, useState } from "react";
import { BellRing, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPushState, isIosBrowserNotInstalled, turnOnPush, PushState } from "@/lib/push";

/** Profile → Account: notification status and a button to turn them on. */
export const NotificationSettings = () => {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { getPushState().then(setState); }, []);

  if (state === null) return null;

  const iosNeedsInstall = (state === "unsupported" || state === "unavailable") && isIosBrowserNotInstalled();

  const message: Record<PushState, string> = {
    granted: "On. You'll get alerts for bookings, booking updates and new messages.",
    default: "Off. Turn on to hear about bookings and messages right away.",
    denied: "Blocked in your browser. Open your browser's site settings for theparkingspace.in and allow notifications.",
    unsupported: "This browser can't show push notifications. Try an up-to-date supported browser.",
    unavailable: "Available on www.theparkingspace.in.",
  };

  return (
    <div className="flex items-start gap-3 rounded-xl border p-3">
      {state === "granted" ? <BellRing className="h-5 w-5 text-primary mt-0.5" /> : <BellOff className="h-5 w-5 text-muted-foreground mt-0.5" />}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">Push notifications</p>
        <p className="text-xs text-muted-foreground">
          {iosNeedsInstall
            ? "On iPhone: tap Share, then “Add to Home Screen”, open the app from there, then turn alerts on."
            : message[state]}
        </p>
        {state === "default" && (
          <Button
            size="sm"
            className="mt-2 h-9 rounded-lg"
            disabled={busy}
            onClick={async () => { setBusy(true); await turnOnPush(); setState(await getPushState()); setBusy(false); }}
          >
            Turn on alerts
          </Button>
        )}
      </div>
    </div>
  );
};
