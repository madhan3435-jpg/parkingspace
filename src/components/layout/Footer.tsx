import { Link } from "react-router-dom";
import { Car } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="hidden md:block bg-card border-t border-border/40">
      <div className="container py-5">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <Link to="/" className="flex items-center gap-2 group">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
              <Car className="h-3.5 w-3.5 text-primary-foreground" />
            </div>
            <span className="text-sm font-bold text-foreground">ParkingSpace</span>
          </Link>

          <p className="text-xs text-muted-foreground">© 2026 ParkingSpace. All rights reserved.</p>

          <div className="flex gap-5 text-xs">
            <Link to="/privacy" className="text-muted-foreground hover:text-foreground transition-colors">Privacy</Link>
            <Link to="/terms" className="text-muted-foreground hover:text-foreground transition-colors">Terms</Link>
            <Link to="/help" className="text-muted-foreground hover:text-foreground transition-colors">Help</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
