import { Link } from "react-router-dom";
import { Brand } from "@/components/Brand";

export const Footer = () => {
  return (
    <footer className="hidden md:block bg-gradient-ink text-sidebar-foreground border-t border-sidebar-border">
      <div className="container py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs space-y-3">
            <Brand size="md" tone="onDark" />
            <p className="text-sm text-sidebar-foreground/60 leading-relaxed">
              Find and book verified parking in seconds. Safe, instant, and fair — with zero platform fees.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm">
            <Link to="/search" className="text-sidebar-foreground/70 hover:text-primary transition-colors">Find Parking</Link>
            <Link to="/about" className="text-sidebar-foreground/70 hover:text-primary transition-colors">About</Link>
            <Link to="/how-it-works" className="text-sidebar-foreground/70 hover:text-primary transition-colors">How It Works</Link>
            <Link to="/help" className="text-sidebar-foreground/70 hover:text-primary transition-colors">Help & Support</Link>
            <Link to="/privacy" className="text-sidebar-foreground/70 hover:text-primary transition-colors">Privacy</Link>
            <Link to="/terms" className="text-sidebar-foreground/70 hover:text-primary transition-colors">Terms</Link>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-sidebar-border flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-sidebar-foreground/50">© 2026 TheParkingSpace. All rights reserved.</p>
          <p className="text-xs text-sidebar-foreground/50">support@theparkingspace.in</p>
        </div>
      </div>
    </footer>
  );
};
