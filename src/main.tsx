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

// Fade out the opening screen (from index.html) once the app has drawn,
// keeping the logo visible for at least ~1.2s so it doesn't just flash.
const splash = document.getElementById("splash");
if (splash) {
  const MIN_VISIBLE_MS = 1200;
  const shownFor = performance.now();
  setTimeout(() => {
    requestAnimationFrame(() => {
      splash.classList.add("hide");
      setTimeout(() => splash.remove(), 500);
    });
  }, Math.max(0, MIN_VISIBLE_MS - shownFor));
}
