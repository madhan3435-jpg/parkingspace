import { Link } from "react-router-dom";
import { Car, Mail, Phone, MapPin } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="bg-foreground text-background">
      <div className="container py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
          {/* Brand */}
          <div className="space-y-5">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary shadow-sm">
                <Car className="h-5 w-5 text-primary-foreground" />
              </div>
              <span className="text-xl font-bold">ParkingSpace</span>
            </Link>
            <p className="text-sm text-background/60 leading-relaxed">
              India's trusted parking booking platform. Find, book, and park with ease across major cities.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-semibold mb-5 text-background">Quick Links</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <Link to="/search" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Find Parking</span>
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">How It Works</span>
                </Link>
              </li>
              <li>
                <Link to="/signup?role=owner" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">List Your Space</span>
                </Link>
              </li>
              <li>
                <Link to="/support" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Help & Support</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Cities */}
          <div>
            <h4 className="font-semibold mb-5 text-background">Popular Cities</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <Link to="/search?city=mumbai" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Mumbai</span>
                </Link>
              </li>
              <li>
                <Link to="/search?city=delhi" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Delhi NCR</span>
                </Link>
              </li>
              <li>
                <Link to="/search?city=bangalore" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Bangalore</span>
                </Link>
              </li>
              <li>
                <Link to="/search?city=hyderabad" className="text-background/60 hover:text-background transition-colors inline-flex items-center gap-1 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Hyderabad</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-semibold mb-5 text-background">Contact Us</h4>
            <ul className="space-y-4 text-sm">
              <li className="flex items-center gap-3 text-background/60">
                <div className="h-8 w-8 rounded-lg bg-background/10 flex items-center justify-center flex-shrink-0">
                  <Mail className="h-4 w-4" />
                </div>
                <span>madhan3435@gmail.com</span>
              </li>
              <li className="flex items-center gap-3 text-background/60">
                <div className="h-8 w-8 rounded-lg bg-background/10 flex items-center justify-center flex-shrink-0">
                  <Phone className="h-4 w-4" />
                </div>
                <span>+91 8142223435</span>
              </li>
              <li className="flex items-center gap-3 text-background/60">
                <div className="h-8 w-8 rounded-lg bg-background/10 flex items-center justify-center flex-shrink-0">
                  <MapPin className="h-4 w-4" />
                </div>
                <span>Hyderabad, India</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-background/10">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-background/50">
            <p>© 2025 ParkingSpace. All rights reserved.</p>
            <div className="flex gap-8">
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
