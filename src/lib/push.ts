/**
 * Web notifications through OneSignal (loaded in index.html, live site only).
 * Each logged-in person is linked to OneSignal by their account id, so the
 * database can send a notification to exactly that person.
 */
type OneSignalSDK = {
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
  Notifications: {
    isPushSupported: () => boolean;
    permission: boolean;
    permissionNative: "default" | "granted" | "denied";
    requestPermission: () => Promise<void>;
    addEventListener: (event: "permissionChange", cb: (granted: boolean) => void) => void;
  };
  User: { PushSubscription: { optedIn?: boolean; optIn: () => Promise<void>; optOut: () => Promise<void> } };
};

declare global {
  interface Window {
    OneSignalDeferred?: Array<(os: OneSignalSDK) => void | Promise<void>>;
  }
}

export const PUSH_AVAILABLE = typeof window !== "undefined" && window.location.hostname === "www.theparkingspace.in";

/** Runs fn once OneSignal is ready. Resolves to undefined where push isn't available. */
export const withOneSignal = <T,>(fn: (os: OneSignalSDK) => T | Promise<T>): Promise<T | undefined> => {
  if (!PUSH_AVAILABLE) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (os) => {
      try { resolve(await fn(os)); } catch { resolve(undefined); }
    });
  });
};

export type PushState = "unavailable" | "unsupported" | "default" | "granted" | "denied";

export const getPushState = async (): Promise<PushState> => {
  if (!PUSH_AVAILABLE) return "unavailable";
  const state = await withOneSignal((os) => {
    if (!os.Notifications.isPushSupported()) return "unsupported" as const;
    return os.Notifications.permissionNative;
  });
  return state ?? "unavailable";
};

/** Must be called from a tap (iPhone requires it). */
export const turnOnPush = () =>
  withOneSignal(async (os) => {
    await os.Notifications.requestPermission();
    if (os.Notifications.permission) await os.User.PushSubscription.optIn();
  });

export const linkPushUser = (userId: string) => withOneSignal((os) => os.login(userId));
export const unlinkPushUser = () => withOneSignal((os) => os.logout());

/** iPhone/iPad Safari outside the home-screen app can't receive web push. */
export const isIosBrowserNotInstalled = () => {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
};
