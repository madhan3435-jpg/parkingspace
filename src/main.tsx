import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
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
