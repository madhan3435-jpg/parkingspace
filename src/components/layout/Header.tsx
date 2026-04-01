import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { Car, Menu, X, User, LogOut, Shield, ChevronDown, RotateCw, Bell } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/ThemeToggle";
import { supabase } from "@/integrations/supabase/client";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDistanceToNow } from "date-fns";

interface Notification {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  type: string;
  data?: Record<string, any> | null;
}

export const Header = () => {
  const { user, role, preferredRole, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [mobileMenuOpen]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!user) { setNotifications([]); setUnreadCount(0); return; }
    const fetchNotifs = async () => {
      setNotifLoading(true);
      const { data } = await supabase
        .from("notifications")
        .select("id, title, message, is_read, created_at, type, data")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (data) {
        setNotifications(data as Notification[]);
        setUnreadCount(data.filter((n) => !n.is_read).length);
      }
      setNotifLoading(false);
    };
    fetchNotifs();

    const channel = supabase
      .channel("notif-header")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, (payload) => {
        const n = payload.new as Notification;
        setNotifications((prev) => [n, ...prev].slice(0, 20));
        setUnreadCount((c) => c + 1);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const markAllRead = async () => {
    if (!user || unreadCount === 0) return;
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const clearAllNotifs = async () => {
    if (!user) return;
    await supabase.from("notifications").delete().eq("user_id", user.id);
    setNotifications([]);
    setUnreadCount(0);
  };

  const toggleNotif = () => {
    setNotifOpen((o) => !o);
    if (!notifOpen && unreadCount > 0) markAllRead();
  };

  const handleNotificationClick = useCallback(async (notif: Notification) => {
    // Mark as read
    if (!notif.is_read) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", notif.id);
      setNotifications((prev) => prev.map((n) => n.id === notif.id ? { ...n, is_read: true } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setNotifOpen(false);

    // Navigate based on type
    const data = notif.data as Record<string, any> | null;
    const bookingId = data?.booking_id;
    const parkingSpaceId = data?.parking_space_id;

    if (notif.type === "new_booking" && bookingId) {
      navigate(`/owner/dashboard?booking=${bookingId}`);
    } else if ((notif.type === "booking_confirmed" || notif.type === "booking_rejected") && bookingId) {
      navigate(`/dashboard?booking=${bookingId}`);
    } else if (notif.type === "booking_status_update" && bookingId) {
      navigate(`/owner/dashboard?booking=${bookingId}`);
    } else if (parkingSpaceId) {
      navigate(`/parking/${parkingSpaceId}`);
    } else {
      navigate("/dashboard");
    }
  }, [navigate]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const getDashboardLink = () => {
    if (role === "admin") return "/admin";
    if (preferredRole === "owner" || role === "owner") return "/owner/dashboard";
    return "/dashboard";
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-background/80 backdrop-blur-lg border-b border-border/50">
      <div className="container flex h-16 items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-sm group-hover:shadow-md transition-shadow">
            <Car className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-bold text-foreground tracking-tight">ParkingSpace</span>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => window.location.reload()}
          className="h-9 w-9 text-muted-foreground hover:text-foreground"
          title="Refresh"
        >
          <RotateCw className="h-4 w-4" />
        </Button>

        <nav className="hidden md:flex items-center gap-1">
          <Link to="/search" className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors">
            Find Parking
          </Link>
          <Link to="/about" className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors">
            About
          </Link>
          {user && (preferredRole === "owner" || role === "owner") && (
            <Link to="/owner/dashboard" className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors">
              My Spaces
            </Link>
          )}
          {user && (preferredRole === "driver" || role === "driver") && (
            <Link to="/dashboard" className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors">
              My Bookings
            </Link>
          )}
        </nav>

        <div className="hidden md:flex items-center gap-2">
          <ThemeToggle />
          {user && <NotificationBell notifRef={notifRef} notifOpen={notifOpen} toggleNotif={toggleNotif} unreadCount={unreadCount} notifications={notifications} notifLoading={notifLoading} onClearAll={clearAllNotifs} onNotificationClick={handleNotificationClick} />}
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 h-9 px-3 hover:bg-muted/50">
                  <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center">
                    {role === 'admin' ? <Shield className="h-4 w-4 text-primary" /> : <User className="h-4 w-4 text-primary" />}
                  </div>
                  <span className="max-w-[120px] truncate text-sm font-medium">
                    {user.user_metadata?.full_name?.split(' ')[0] || 'Account'}
                  </span>
                  {role === 'admin' && (
                    <Badge className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 font-medium border-0">Admin</Badge>
                  )}
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 p-2">
                {role === 'admin' && (
                  <>
                    <DropdownMenuItem asChild className="rounded-lg">
                      <Link to="/admin" className="cursor-pointer font-medium text-primary gap-2">
                        <Shield className="h-4 w-4" />Admin Dashboard
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-2" />
                  </>
                )}
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link to={getDashboardLink()} className="cursor-pointer gap-2"><User className="h-4 w-4" />Dashboard</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link to="/profile" className="cursor-pointer gap-2"><User className="h-4 w-4" />Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-2" />
                <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive gap-2 rounded-lg">
                  <LogOut className="h-4 w-4" />Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="h-9 px-4 hover:bg-muted/50">
                <Link to="/login">Sign In</Link>
              </Button>
              <Button size="sm" asChild className="h-9 px-4 shadow-sm hover:shadow-md transition-shadow rounded-full">
                <Link to="/signup">Get Started</Link>
              </Button>
            </>
          )}
        </div>

        <div className="md:hidden flex items-center gap-1">
          {user && <NotificationBell notifRef={notifRef} notifOpen={notifOpen} toggleNotif={toggleNotif} unreadCount={unreadCount} notifications={notifications} notifLoading={notifLoading} onClearAll={clearAllNotifs} onNotificationClick={handleNotificationClick} />}
          <ThemeToggle />
          <button className="p-2 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X className="h-5 w-5 text-foreground" /> : <Menu className="h-5 w-5 text-foreground" />}
          </button>
        </div>
      </div>

      {/* Left-side drawer menu */}
      <div
        className={`md:hidden fixed inset-0 z-[60] pointer-events-none transition-opacity duration-300 ${mobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0"}`}
      >
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        {/* Drawer panel */}
        <div
          className={`absolute top-0 left-0 bottom-0 w-72 bg-background shadow-2xl transition-transform duration-300 ease-out overflow-y-auto overscroll-contain ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          {/* Drawer header */}
          <div className="flex items-center justify-between p-4 border-b border-border/50">
            <Link to="/" className="flex items-center gap-2" onClick={() => setMobileMenuOpen(false)}>
              <div className="h-8 w-8 rounded-xl bg-primary flex items-center justify-center">
                <Car className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-foreground">ParkingSpace</span>
            </Link>
            <button className="p-2 rounded-lg hover:bg-muted/50" onClick={() => setMobileMenuOpen(false)}>
              <X className="h-5 w-5 text-foreground" />
            </button>
          </div>
          {/* Nav links */}
          <nav className="flex flex-col gap-1 p-4">
            <Link to="/search" className="text-sm font-medium p-3 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Find Parking</Link>
            <Link to="/about" className="text-sm font-medium p-3 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>About</Link>
            <div className="h-px bg-border/50 my-2" />
            <Link to="/how-it-works" className="text-sm p-3 rounded-lg hover:bg-muted/50 transition-colors text-muted-foreground" onClick={() => setMobileMenuOpen(false)}>How It Works</Link>
            <Link to="/support" className="text-sm p-3 rounded-lg hover:bg-muted/50 transition-colors text-muted-foreground" onClick={() => setMobileMenuOpen(false)}>Help & Support</Link>
            {user ? (
              <>
                <div className="h-px bg-border/50 my-2" />
                <Link to="/owner/dashboard" className="text-sm font-medium p-3 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>My Spaces</Link>
                <Link to={getDashboardLink()} className="text-sm font-medium p-3 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Dashboard</Link>
                <Link to="/profile" className="text-sm font-medium p-3 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Profile</Link>
                <button onClick={() => { handleSignOut(); setMobileMenuOpen(false); }} className="text-sm font-medium p-3 rounded-lg hover:bg-destructive/10 text-left text-destructive transition-colors">
                  Sign Out
                </button>
              </>
            ) : (
              <div className="flex flex-col gap-2 pt-4 border-t border-border/50 mt-2">
                <Button variant="outline" size="sm" asChild className="h-10">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>Sign In</Link>
                </Button>
                <Button size="sm" asChild className="h-10 rounded-full">
                  <Link to="/signup" onClick={() => setMobileMenuOpen(false)}>Get Started</Link>
                </Button>
              </div>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
};

/* ─── Notification Bell ─── */
const NotificationBell = ({
  notifRef, notifOpen, toggleNotif, unreadCount, notifications, notifLoading, onClearAll, onNotificationClick,
}: {
  notifRef: React.RefObject<HTMLDivElement>;
  notifOpen: boolean;
  toggleNotif: () => void;
  unreadCount: number;
  notifications: Notification[];
  notifLoading: boolean;
  onClearAll: () => void;
  onNotificationClick: (notif: Notification) => void;
}) => (
  <div ref={notifRef} className="relative">
    <Button variant="ghost" size="icon" className="h-9 w-9 relative" onClick={toggleNotif}>
      <Bell className="h-4 w-4" />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </Button>
    {notifOpen && (
      <div className="fixed inset-x-0 top-16 mx-auto w-[calc(100vw-1rem)] max-w-xs sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:mx-0 rounded-xl border border-border bg-popover shadow-xl z-[60] animate-fade-in">
        <div className="flex items-center justify-between p-3 border-b border-border">
          <h4 className="text-sm font-semibold">Notifications</h4>
          {notifications.length > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground px-2" onClick={onClearAll}>
              Clear all
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-72">
          {notifLoading ? (
            <p className="p-4 text-center text-sm text-muted-foreground">Loading…</p>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center">
              <Bell className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No notifications yet</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => onNotificationClick(n)}
                  className={`w-full p-3 text-left hover:bg-muted/50 transition-colors cursor-pointer ${!n.is_read ? "bg-primary/5" : ""}`}
                >
                  <p className="text-sm font-medium leading-tight">{n.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                  <p className="text-[10px] text-muted-foreground/60 mt-1">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                  </p>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    )}
  </div>
);
