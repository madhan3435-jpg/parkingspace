import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import "./index.css";

import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);

// Fade out the opening screen (from index.html) once the app has drawn.
// The logo stays briefly while the app starts, then fades out. Change SPLASH_MS to make it shorter or longer.
const SPLASH_MS = 700;
const splash = document.getElementById("splash");
if (splash) {
  const MIN_VISIBLE_MS = SPLASH_MS;
  const shownFor = performance.now();
  setTimeout(() => {
    requestAnimationFrame(() => {
      splash.classList.add("hide");
      setTimeout(() => splash.remove(), 350);
    });
  }, Math.max(0, MIN_VISIBLE_MS - shownFor));
}


// One service worker for the whole site: public/OneSignalSDKWorker.js handles
// both push alerts (OneSignal) and app caching. A browser runs only one worker
// at the site root, so registering a different file here would switch push
// alerts off. If that file is already registered (OneSignal adds settings to
// its address), leave it alone; otherwise register it (production only).
const SERVICE_WORKER_PATH = "/OneSignalSDKWorker.js";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const existing = await navigator.serviceWorker.getRegistration("/");
      const worker = existing?.active ?? existing?.waiting ?? existing?.installing;
      if (existing && worker && new URL(worker.scriptURL).pathname === SERVICE_WORKER_PATH) {
        // Explicitly check for a new worker build on each app load. This helps
        // installed PWAs pick up deployments without waiting for the browser's
        // periodic service-worker update check.
        await existing.update();
        return;
      }
      await navigator.serviceWorker.register(SERVICE_WORKER_PATH, { scope: "/" });
    } catch (error) {
      console.error("TheParkingSpace service worker registration failed:", error);
    }
  });
}
