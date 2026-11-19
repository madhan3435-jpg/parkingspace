import React from "react";

interface State {
  hasError: boolean;
}

interface Props {
  children: React.ReactNode;
}

/**
 * Prevent an unexpected React render error from leaving the entire app blank.
 * The original error and component stack are kept in the browser console for diagnosis.
 */
export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[TheParkingSpace] App render failed:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
          <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-center shadow-lg">
            <h1 className="font-display text-2xl font-bold">Something went wrong</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              The page could not be displayed. Your account and bookings have not been deleted.
              Please reload the app. If this keeps happening, contact support@theparkingspace.in.
            </p>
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
