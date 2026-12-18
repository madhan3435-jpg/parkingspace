import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { BellRing, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { getPushState, linkPushUser, turnOnPush, unlinkPushUser, PUSH_AVAILABLE } from "@/lib/push";

const DISMISS_KEY = "push-prompt-dismissed-at";
const ASK_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 1. Links the logged-in person to OneSignal (so the database can notify them).
 * 2. Shows a small "Turn on alerts" card after login, until they choose.
 */
export const PushManager = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!PUSH_AVAILABLE) return;
    if (!user) { unlinkPushUser(); setShow(false); return; }
    linkPushUser(user.id);

    let dismissedAt = 0;
    try { dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0); } catch { /* storage unavailable */ }
    if (Date.now() - dismissedAt < ASK_AGAIN_MS) return;

    // Ask a few seconds after login, not over the opening screen
    const t = window.setTimeout(() => {
      getPushState().then((s) => setShow(s === "default"));
    }, 4000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!show || pathname.startsWith("/admin")) return null;

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* storage unavailable */ }
    setShow(false);
  };

  const enable = async () => {
    setBusy(true);
    await turnOnPush();
    setBusy(false);
    setShow(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Turn on booking and message alerts"
      className="fixed inset-x-3 bottom-24 md:bottom-6 md:left-auto md:right-6 md:w-96 z-50 rounded-2xl border bg-card p-4 shadow-xl"
    >
      <button type="button" onClick={dismiss} aria-label="Not now" className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
      <div className="flex gap-3 pr-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <BellRing className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold">Get booking and message alerts</p>
          <p className="text-sm text-muted-foreground">Get notified about new booking requests, booking updates and unread messages.</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-11 rounded-xl" onClick={dismiss}>Not now</Button>
        <Button className="h-11 rounded-xl" onClick={enable} disabled={busy}>Turn on</Button>
      </div>
    </div>
  );
};
