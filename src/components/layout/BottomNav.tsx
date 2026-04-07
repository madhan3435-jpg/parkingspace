import { memo } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, Search, Calendar, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const tabs = [
  { icon: Home, label: "Home", path: "/" },
  { icon: Search, label: "Search", path: "/search" },
  { icon: Calendar, label: "Bookings", path: "/dashboard" },
  { icon: User, label: "Profile", path: "/profile" },
];

export const BottomNav = memo(() => {
  const { pathname } = useLocation();
  const { user } = useAuth();

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-background/95 backdrop-blur-xl border-t border-border/50 safe-area-bottom">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {tabs.map(({ icon: Icon, label, path }) => {
          const active = pathname === path || (path === "/dashboard" && pathname.startsWith("/dashboard"));
          const needsAuth = path === "/dashboard" || path === "/profile";
          const href = needsAuth && !user ? "/login" : path;

          return (
            <Link
              key={path}
              to={href}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-xl transition-colors ${
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`} />
              <span className={`text-[10px] font-medium ${active ? "font-semibold" : ""}`}>
                {label}
              </span>
              {active && (
                <div className="h-0.5 w-5 rounded-full bg-primary mt-0.5" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
});

BottomNav.displayName = "BottomNav";
