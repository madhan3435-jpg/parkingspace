import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { Menu, X, User, LogOut, Shield, ChevronDown, Bell, Calendar, ParkingSquare, Plus, Star, MessageCircle } from "lucide-react";
import { useUnreadChats } from "@/lib/chat";
import { RateAppDialog } from "@/components/rating/RateAppDialog";
import { useState, useEffect } from "react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Brand } from "@/components/Brand";
import { supabase } from "@/integrations/supabase/client";

export const Header = () => {
  const { user, role, isFounder, signOut } = useAuth();
  const unreadChats = useUnreadChats(!!user);
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) { setUnreadCount(0); return; }
    const fetchUnread = async () => {
      const { data } = await supabase.from("notifications").select("id")
        .eq("user_id", user.id).eq("is_read", false);
      setUnreadCount(data?.length ?? 0);
    };
    fetchUnread();
    const channel = supabase.channel("notif-header-count")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, fetchUnread)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id]);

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
            ...(user ? [{ to: "/bookings", label: "My Bookings" }, { to: "/owner/dashboard", label: "My Spaces" }] : []),
          ].map((item) => (
            <Link key={item.to} to={item.to} className="relative px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground rounded-full transition-colors after:absolute after:inset-x-4 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform hover:after:scale-x-100">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-1.5">
          <ThemeToggle />
          {user && (
            <Link to="/messages" aria-label={unreadChats > 0 ? `Messages, ${unreadChats} new` : "Messages"} className="relative rounded-lg p-2 hover:bg-muted/50 transition-colors">
              <MessageCircle className="h-4 w-4" />
              {unreadChats > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {unreadChats > 9 ? "9+" : unreadChats}
                </span>
              )}
            </Link>
          )}
          {user && <Link to="/notifications" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"} className="relative rounded-lg p-2 hover:bg-muted/50 transition-colors">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unreadCount > 9 ? "9+" : unreadCount}</span>}
            </Link>}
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
                <DropdownMenuItem asChild className="rounded-lg"><Link to="/messages" className="cursor-pointer gap-2"><MessageCircle className="h-4 w-4" />Messages{unreadChats > 0 ? ` (${unreadChats})` : ""}</Link></DropdownMenuItem>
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
            <Link to="/messages" aria-label={unreadChats > 0 ? `Messages, ${unreadChats} new` : "Messages"} className="relative rounded-lg p-2 hover:bg-muted/50 transition-colors">
              <MessageCircle className="h-4 w-4" />
              {unreadChats > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {unreadChats > 9 ? "9+" : unreadChats}
                </span>
              )}
            </Link>
          )}
          {user && <Link to="/notifications" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"} className="relative rounded-lg p-2 hover:bg-muted/50 transition-colors">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unreadCount > 9 ? "9+" : unreadCount}</span>}
            </Link>}
          <ThemeToggle />
          <button className="p-2 rounded-lg hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-border/40 bg-background p-4 pb-28 animate-fade-in max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain">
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
                <Link to="/messages" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Messages{unreadChats > 0 ? ` (${unreadChats})` : ""}</Link>
                <Link to="/notifications" className="text-sm font-medium p-3 rounded-xl hover:bg-muted/50 transition-colors" onClick={() => setMobileMenuOpen(false)}>Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}</Link>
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

