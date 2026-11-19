// TheParkingSpace service worker — the ONLY service worker on this site.
//
// A browser can run just one service worker at the site root. This file does
// both jobs, so push alerts and app caching never replace each other:
//   1. Push notifications (OneSignal) — the line below must stay first.
//   2. App-shell caching for the installed app (PWA).
//
// OneSignal looks for this exact file name at the site root by default, so no
// OneSignal setting needs to change. Never register a second worker at "/".
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");

const CACHE_PREFIX = "theparkingspace-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const APP_SHELL = ["/", "/favicon.png", "/apple-touch-icon.png", "/splash-logo.webp"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Remove only our own old caches; leave anything else alone.
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never touch cross-origin traffic (Supabase, OneSignal, Google), non-GET
  // requests, or API/auth paths. Logins and data always come from the network.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/rest/") || url.pathname.startsWith("/auth/")) return;

  // Pages: network first, cached home page only when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match("/");
        return cached || Response.error();
      })
    );
    return;
  }

  // Static files from this site (Vite gives them unique names on each deploy).
  if (/\.(?:js|css|png|webp|svg|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});
