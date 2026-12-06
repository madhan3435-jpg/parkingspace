import * as Sentry from "@sentry/react";

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;

// Error monitoring only: no session replay, performance tracing, or user PII.
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    sendDefaultPii: false,
  });

  // Temporary, explicit connection check. Runs only when ?sentry_test=1 is present.
  if (new URLSearchParams(window.location.search).get("sentry_test") === "1") {
    Sentry.captureMessage("TPS Sentry connection test", "info");
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("sentry_test");
    window.history.replaceState({}, "", cleanUrl.toString());
  }
}
