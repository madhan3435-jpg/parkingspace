import { Link } from "react-router-dom";
import { Car, Mail, Phone, MapPin } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="bg-foreground text-background">
      <div className="container py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <Car className="h-5 w-5 text-primary-foreground" />
              </div>
              <span className="text-xl font-bold">ParkingSpace</span>
            </Link>
            <p className="text-sm text-muted-foreground">
              India's trusted parking booking platform. Find, book, and park with ease across major cities.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-semibold mb-4">Quick Links</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/search" className="text-muted-foreground hover:text-background transition-colors">
                  Find Parking
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="text-muted-foreground hover:text-background transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/signup?role=owner" className="text-muted-foreground hover:text-background transition-colors">
                  List Your Space
                </Link>
              </li>
              <li>
                <Link to="/support" className="text-muted-foreground hover:text-background transition-colors">
                  Help & Support
                </Link>
              </li>
            </ul>
          </div>

          {/* Cities */}
          <div>
            <h4 className="font-semibold mb-4">Popular Cities</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/search?city=mumbai" className="text-muted-foreground hover:text-background transition-colors">
                  Mumbai
                </Link>
              </li>
              <li>
                <Link to="/search?city=delhi" className="text-muted-foreground hover:text-background transition-colors">
                  Delhi NCR
                </Link>
              </li>
              <li>
                <Link to="/search?city=bangalore" className="text-muted-foreground hover:text-background transition-colors">
                  Bangalore
                </Link>
              </li>
              <li>
                <Link to="/search?city=hyderabad" className="text-muted-foreground hover:text-background transition-colors">
                  Hyderabad
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-semibold mb-4">Contact Us</h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-2 text-muted-foreground">
                <Mail className="h-4 w-4" />
                support@parkingspace.in
              </li>
              <li className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4" />
                +91 1800-123-4567
              </li>
              <li className="flex items-start gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4 mt-0.5" />
                <span>Mumbai, Maharashtra, India</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-8 border-t border-muted-foreground/20">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-muted-foreground">
            <p>© 2025 ParkingSpace. All rights reserved.</p>
            <div className="flex gap-6">
              <Link to="/privacy" className="hover:text-background transition-colors">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-background transition-colors">
                Terms of Service
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
