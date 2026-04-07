import { Link } from "react-router-dom";
import { Car } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="hidden md:block bg-card border-t border-border/50">
      <div className="container py-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <Link to="/" className="flex items-center gap-2 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary shadow-sm">
              <Car className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-base font-bold text-foreground">ParkingSpace</span>
          </Link>

          <p className="text-xs text-muted-foreground">
            © 2026 ParkingSpace. All rights reserved.
          </p>

          <div className="flex gap-6 text-sm">
            <Link to="/privacy" className="text-muted-foreground hover:text-foreground transition-colors">
              Privacy
            </Link>
            <Link to="/terms" className="text-muted-foreground hover:text-foreground transition-colors">
              Terms
            </Link>
            <Link to="/help" className="text-muted-foreground hover:text-foreground transition-colors">
              Help
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
