import React from "react";
import * as Sentry from "@sentry/react";

interface State {
  hasError: boolean;
  errorMessage: string;
  componentStack: string;
}

interface Props {
  children: React.ReactNode;
}

/**
 * Prevent an unexpected React render error from leaving the entire app blank.
 * Show a compact diagnostic on the recovery screen so mobile testers can report it.
 */
export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, errorMessage: "", componentStack: "" };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } });
    console.error("[TheParkingSpace] App render failed:", error, info.componentStack);
    this.setState({ componentStack: info.componentStack || "" });
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
          <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-center shadow-lg">
            <h1 className="font-display text-2xl font-bold">Something went wrong</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              The page could not be displayed. Your account and bookings have not been deleted.
              Please share the diagnostic details below with support.
            </p>
            <details className="mt-4 rounded-xl bg-muted p-3 text-left">
              <summary className="cursor-pointer text-sm font-semibold">Error details</summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs">
                {this.state.errorMessage.slice(0, 1200)}
                {this.state.componentStack.slice(0, 2400)}
              </pre>
            </details>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground"
            >
              Reload app
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
