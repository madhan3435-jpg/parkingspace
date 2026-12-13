import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { Menu, X, User, LogOut, Shield, ChevronDown, Bell, Calendar, ParkingSquare, Plus, Star, MessageCircle, AlertTriangle, Info } from "lucide-react";
import { useUnreadChats } from "@/lib/chat";
import { RateAppDialog } from "@/components/rating/RateAppDialog";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Brand } from "@/components/Brand";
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
  const { user, role, isFounder, signOut } = useAuth();
  const unreadChats = useUnreadChats(!!user);
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!user) { setNotifications([]); setUnreadCount(0); return; }
    const fetchNotifs = async () => {
      setNotifLoading(true);
      const { data } = await supabase.from("notifications").select("id, title, message, is_read, created_at, type, data").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20);
      if (data) { setNotifications(data as Notification[]); setUnreadCount(data.filter((n) => !n.is_read).length); }
      setNotifLoading(false);
    };
    fetchNotifs();
    const channel = supabase.channel("notif-header").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, (payload) => {
      const n = payload.new as Notification;
      setNotifications((prev) => [n, ...prev].slice(0, 20));
      setUnreadCount((c) => c + 1);
    }).subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const markAllRead = async () => {
    if (!user || unreadCount === 0) return;
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const clearAllNotifs = async () => {
    if (!user) return;
    const { error } = await supabase.from("notifications").delete().eq("user_id", user.id);
    if (error) return;   // keep the list if it could not be cleared
    setNotifications([]);
    setUnreadCount(0);
  };

  const toggleNotif = () => {
    setNotifOpen((o) => !o);
    if (!notifOpen && unreadCount > 0) markAllRead();
  };

  const handleNotificationClick = useCallback(async (notif: Notification) => {
    if (!notif.is_read) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", notif.id);
      setNotifications((prev) => prev.map((n) => n.id === notif.id ? { ...n, is_read: true } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setNotifOpen(false);
    const data = notif.data as Record<string, any> | null;
    if (notif.type === "chat_message") navigate(data?.parking_space_id && data?.chat_with ? `/messages?space=${data.parking_space_id}&with=${data.chat_with}` : "/messages");
    else if (notif.type === "new_booking") navigate("/owner/dashboard");
    else if (notif.type === "booking_confirmed" || notif.type === "booking_rejected") navigate("/bookings");
    else if (notif.type === "booking_status_update" || notif.type === "extension_request") navigate("/owner/dashboard");
    else if (notif.type === "extension_answer") navigate("/bookings");
    else if (notif.type.startsWith("space_")) navigate("/owner/dashboard");
    else if (notif.type === "new_signup") navigate("/admin/users");
    else if (notif.type === "owner_removed_space") navigate("/admin/spaces");
    else if (notif.type === "admin_warning") navigate("/help");
    else if (data?.parking_space_id) navigate(`/parking/${data.parking_space_id}`);
    else navigate("/");
  }, [navigate]);

  const handleSignOut = async () => { await signOut(); navigate("/"); };


  return (
    <header className="sticky top-0 z-50 w-full bg-background/80 backdrop-blur-xl border-b border-border/60">
      <div className="container flex h-16 items-center justify-between">
        <Brand size="md" />

        <nav className="hidden md:flex items-center gap-1">
          {[
            { to: "/search", label: "Find Parking" },
            { to: "/about", label: "About" },
            // One account does both: book parking and list a space
            ...(user ? [{ to: "/bookings", label: "My Bookings" }, { to: "/messages", label: unreadChats > 0 ? `Inbox (${unreadChats})` : "Inbox" }, { to: "/owner/dashboard", label: "My Spaces" }] : []),
          ].map((item) => (
            <Link key={item.to} to={item.to} className="relative px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground rounded-full transition-colors after:absolute after:inset-x-4 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform hover:after:scale-x-100">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-1.5">
          <ThemeToggle />
          {user && (
            <Link to="/messages" aria-label={unreadChats > 0 ? `Inbox, ${unreadChats} new` : "Inbox"} className="relative rounded-lg p-2 hover:bg-muted/50 transition-colors">
              <MessageCircle className="h-4 w-4" />
              {unreadChats > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {unreadChats > 9 ? "9+" : unreadChats}
                </span>
              )}
            </Link>
          )}
          {user && <NotificationBell notifRef={notifRef} notifOpen={notifOpen} toggleNotif={toggleNotif} unreadCount={unreadCount} notifications={notifications} notifLoading={notifLoading} onClearAll={clearAllNotifs} onNotificationClick={handleNotificationClick} />}
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 h-9 px-3">
                  <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center">
                    {role === "admin" ? <Shield className="h-3.5 w-3.5 text-primary" /> : <User className="h-3.5 w-3.5 text-primary" />}
                  </div>
                  <span className="max-w-[100px] truncate text-sm font-medium">{user.user_metadata?.full_name?.split(" ")[0] || "Account"}</span>
                  {role === "admin" && <Badge className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 border-0">{isFounder ? "Founder" : "Admin"}</Badge>}
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 p-1.5">
                {role === "admin" && (
                  <>
                    <DropdownMenuItem asChild className="rounded-lg"><Link to="/admin" className="cursor-pointer font-medium text-primary gap-2"><Shield className="h-4 w-4" />{isFounder ? "Founder Dashboard" : "Admin Dashboard"}</Link></DropdownMenuItem>
                    <DropdownMenuSeparator className="my-1.5" />
                  </>
                )}
                <DropdownMenuItem asChild className="rounded-lg"><Link to="/bookings" className="cursor-pointer gap-2"><Calendar className="h-4 w-4" />My Bookings</Link></DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg"><Link to="/owner/dashboard" className="cursor-pointer gap-2"><ParkingSquare className="h-4 w-4" />My Spaces</Link></DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg"><Link to="/messages" className="cursor-pointer gap-2"><MessageCircle className="h-4 w-4" />Inbox{unreadChats > 0 ? ` (${unreadChats})` : ""}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg"><Link to="/owner/spaces/new" className="cursor-pointer gap-2"><Plus className="h-4 w-4" />List a space</Link></DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg"><Link to="/profile" className="cursor-pointer gap-2"><User className="h-4 w-4" />Profile</Link></DropdownMenuItem>
                <DropdownMenuSeparator className="my-1.5" />
                <DropdownMenuItem onClick={() => setRateOpen(true)} className="cursor-pointer gap-2 rounded-lg"><Star className="h-4 w-4" />Rate the app</DropdownMenuItem>
                <DropdownMenuSeparator className="my-1.5" />
                <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive gap-2 rounded-lg"><LogOut className="h-4 w-4" />Log out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="h-9 px-4 rounded-full"><Link to="/login">Sign In</Link></Button>
              <Button size="sm" asChild className="h-9 px-5 rounded-full bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity"><Link to="/signup">Get Started</Link></Button>
            </>
          )}
        </div>

        <div className="md:hidden flex items-center gap-0.5">
          {user && (
            <Link to="/messages" aria-label={unreadChats > 0 ? `Inbox, ${unreadChats} new` : "Inbox"} className="relative rounded-lg p-2 hover:bg-muted/50 transition-colors">
              <MessageCircle className="h-4 w-4" />
              {unreadChats > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {unreadChats > 9 ? "9+" : unreadChats}
                </span>
              )}
            </Link>
          )}
          {user && <NotificationBell notifRef={notifRef} notifOpen={notifOpen} toggleNotif={toggleNotif} unreadCount={unreadCount} notifications={notifications} notifLoading={notifLoading} onClearAll={clearAllNotifs} onNotificationClick={handleNotificationClick} />}
          <ThemeToggle />
          <button className="p-2 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-border/40 bg-background p-4 animate-fade-in">
          <nav className="flex flex-col gap-1">
            <Link to="/search" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Find Parking</Link>
            <Link to="/about" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>About</Link>
            <div className="h-px bg-border/40 my-2" />
            <Link to="/how-it-works" className="text-sm p-3 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground" onClick={() => setMobileMenuOpen(false)}>How It Works</Link>
            <Link to="/support" className="text-sm p-3 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground" onClick={() => setMobileMenuOpen(false)}>Help & Support</Link>
            {user ? (
              <>
                <div className="h-px bg-border/40 my-2" />
                {role === "admin" && (
                  <Link to="/admin" className="flex items-center gap-2 text-sm font-semibold text-primary p-3 rounded-xl bg-primary/5 hover:bg-primary/10 transition-colors" onClick={() => setMobileMenuOpen(false)}>
                    <Shield className="h-4 w-4" />{isFounder ? "Founder Dashboard" : "Admin Dashboard"}
                  </Link>
                )}
                <Link to="/bookings" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>My Bookings</Link>
                <Link to="/messages" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Inbox{unreadChats > 0 ? ` (${unreadChats})` : ""}</Link>
                <Link to="/owner/dashboard" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>My Spaces</Link>
                <Link to="/owner/spaces/new" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>List a space</Link>
                <Link to="/profile" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Profile</Link>
                <button onClick={() => { setRateOpen(true); setMobileMenuOpen(false); }} className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 text-left transition-colors">Rate the app</button>
                <button onClick={() => { handleSignOut(); setMobileMenuOpen(false); }} className="text-sm font-medium p-3 rounded-xl hover:bg-destructive/10 text-left text-destructive transition-colors">Log out</button>
              </>
            ) : (
              <div className="flex flex-col gap-2 pt-4 border-t border-border/40 mt-2">
                <Button variant="outline" size="sm" asChild className="h-11 rounded-xl"><Link to="/login" onClick={() => setMobileMenuOpen(false)}>Sign In</Link></Button>
                <Button size="sm" asChild className="h-11 rounded-full bg-gradient-primary shadow-primary"><Link to="/signup" onClick={() => setMobileMenuOpen(false)}>Get Started</Link></Button>
              </div>
            )}
          </nav>
        </div>
      )}
      <RateAppDialog open={rateOpen} onOpenChange={setRateOpen} />
    </header>
  );
};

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
      <div className="fixed inset-x-0 top-14 mx-auto w-[calc(100vw-1.5rem)] max-w-xs sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:mx-0 rounded-2xl border border-border bg-popover shadow-xl z-[60] animate-fade-in overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
          <h4 className="text-sm font-semibold">Notifications</h4>
          {notifications.length > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground px-2" onClick={onClearAll}>Clear all</Button>
          )}
        </div>
        <ScrollArea className="h-[min(70dvh,28rem)] max-h-[70dvh] touch-pan-y overscroll-contain">
          {notifLoading ? (
            <p className="p-4 text-center text-sm text-muted-foreground">Loading…</p>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center">
              <Bell className="h-8 w-8 mx-auto mb-2 text-muted-foreground/20" />
              <p className="text-sm text-muted-foreground">No notifications yet</p>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {notifications.map((n) => (
                <button key={n.id} onClick={() => onNotificationClick(n)} className={`w-full p-3.5 text-left hover:bg-muted/50 transition-colors cursor-pointer ${!n.is_read ? "bg-primary/5" : ""}`}>
                  <div className="flex items-center gap-2">
                    {n.type === "admin_warning" ? <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" /> : n.type === "admin_information" ? <Info className="h-4 w-4 shrink-0 text-blue-600" /> : null}
                    <p className={`text-sm font-medium leading-tight ${n.type === "admin_warning" ? "text-amber-700 dark:text-amber-400" : n.type === "admin_information" ? "text-blue-700 dark:text-blue-400" : ""}`}>{n.type === "admin_warning" ? "Warning from TheParkingSpace" : n.type === "admin_information" ? "A message from TheParkingSpace" : n.title}</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                  <p className="text-[10px] text-muted-foreground/50 mt-1">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</p>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    )}
  </div>
);
