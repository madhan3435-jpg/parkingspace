import "./instrument";
import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import "./index.css";

import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";

const rootElement = document.getElementById("root")!;
const app = (
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);

// SEO routes arrive with real React markup from the build. Hydrate it in place;
// development and any intentionally empty shell still use createRoot.
if (rootElement.hasChildNodes()) {
  hydrateRoot(rootElement, app);
} else {
  createRoot(rootElement).render(app);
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
      if (worker && new URL(worker.scriptURL).pathname === SERVICE_WORKER_PATH) return;
      await navigator.serviceWorker.register(SERVICE_WORKER_PATH, { scope: "/" });
    } catch (error) {
      console.error("TheParkingSpace service worker registration failed:", error);
    }
  });
}
