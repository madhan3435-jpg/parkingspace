import { memo } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, Search, Calendar, User, ParkingSquare, MessageCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const tabs = [
  { icon: Home, label: "Home", path: "/" },
  { icon: Search, label: "Search", path: "/search" },
  { icon: Calendar, label: "Bookings", path: "/bookings" },
  { icon: MessageCircle, label: "Inbox", path: "/messages" },
  // Everyone can list a space too (one account does both)
  { icon: ParkingSquare, label: "My Spaces", path: "/owner/dashboard" },
  { icon: User, label: "Profile", path: "/profile" },
];

export const BottomNav = memo(() => {
  const { pathname } = useLocation();
  const { user } = useAuth();

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 safe-area-bottom px-3 pb-3 pt-2 pointer-events-none">
      <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-around rounded-[1.75rem] border border-border bg-card/90 backdrop-blur-xl px-2 py-2 shadow-lg">
        {tabs.map(({ icon: Icon, label, path }) => {
          const active = pathname === path || (path === "/dashboard" && pathname.startsWith("/dashboard"));
          const needsAuth = path === "/dashboard" || path === "/bookings" || path === "/messages" || path === "/profile" || path === "/owner/dashboard";
          const href = needsAuth && !user ? "/login" : path;

          return (
            <Link
              key={path}
              to={href}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <span
                className={`flex h-9 w-12 items-center justify-center rounded-full transition-all duration-300 ${
                  active
                    ? "bg-gradient-primary text-primary-foreground shadow-primary"
                    : "text-muted-foreground"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.4]" : ""}`} />
              </span>
              <span
                className={`text-[10px] transition-colors ${
                  active ? "font-semibold text-foreground" : "font-medium text-muted-foreground"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
});

BottomNav.displayName = "BottomNav";
