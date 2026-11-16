import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  MapPin, Calendar, Car, Heart, Clock, Search, ChevronRight, Plus,
  Bell, CheckCircle, XCircle, AlertCircle, Loader2,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { tidyExpiredBookings } from "@/lib/rpc";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

const Dashboard = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [upcoming, setUpcoming] = useState<{ id: string; start_time: string; status: string; parking_spaces: { name: string } | null }[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await tidyExpiredBookings();
      const { data } = await supabase
        .from("bookings")
        .select("id, start_time, status, parking_spaces (name)")
        .eq("user_id", user.id)
        .in("status", ["pending", "confirmed", "active"])
        .order("start_time", { ascending: true })
        .limit(3);
      setUpcoming((data ?? []) as unknown as typeof upcoming);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      fetchNotifications();
      const channel = supabase
        .channel("user-notifications")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, (payload) => {
          setNotifications((prev) => [payload.new as Notification, ...prev].slice(0, 5));
        })
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const fetchNotifications = async () => {
    if (!user) return;
    setLoadingNotifications(true);
    const { data, error } = await supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5);
    if (!error && data) setNotifications(data);
    setLoadingNotifications(false);
  };

  const markAsRead = async (notificationId: string) => {
    await supabase.from("notifications").update({ is_read: true }).eq("id", notificationId);
    setNotifications((prev) => prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n)));
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "booking_confirmed": return <CheckCircle className="h-5 w-5 text-emerald-500 shrink-0" />;
      case "booking_rejected":
      case "booking_cancelled": return <XCircle className="h-5 w-5 text-destructive shrink-0" />;
      case "booking_update": return <AlertCircle className="h-5 w-5 text-warning shrink-0" />;
      default: return <Bell className="h-5 w-5 text-primary shrink-0" />;
    }
  };

  const quickActions = [
    { icon: Search, title: "Find Parking", description: "Search nearby spots", link: "/search" },
    { icon: Calendar, title: "My Bookings", description: "View booking history", link: "/bookings" },
    { icon: Car, title: "My Spaces", description: "List or manage your space", link: "/owner/dashboard" },
    { icon: Heart, title: "Messages", description: "Chats about a space", link: "/messages" },
  ];

  return (
    <MainLayout>
      <div className="container max-w-3xl py-6 px-5 space-y-6">
        {/* Welcome */}
        <div>
          <h1 className="text-2xl font-bold">
            Welcome, {user?.user_metadata?.full_name?.split(" ")[0] || "there"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Find and book your perfect parking spot.</p>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3">
          {quickActions.map((action) => (
            <Link key={action.title} to={action.link}>
              <Card className="h-full hover:shadow-md transition-shadow group">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="h-10 w-10 bg-primary/10 rounded-xl flex items-center justify-center">
                      <action.icon className="h-5 w-5 text-primary" />
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/40 group-hover:text-primary transition-colors" />
                  </div>
                  <h3 className="font-semibold text-sm">{action.title}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{action.description}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Notifications */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2.5">
              <Bell className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Notifications</CardTitle>
                <CardDescription className="text-xs">Latest booking updates</CardDescription>
              </div>
            </div>
            {notifications.filter((n) => !n.is_read).length > 0 && (
              <Badge variant="default" className="text-[10px] h-5">
                {notifications.filter((n) => !n.is_read).length} new
              </Badge>
            )}
          </CardHeader>
          <CardContent className="pt-0">
            {loadingNotifications ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : notifications.length > 0 ? (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    className={`w-full flex items-start gap-3 p-3 rounded-xl text-left transition-colors ${
                      n.is_read ? "hover:bg-muted/50" : "bg-primary/5 hover:bg-primary/10"
                    }`}
                    onClick={() => markAsRead(n.id)}
                  >
                    {getNotificationIcon(n.type)}
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${!n.is_read ? "font-medium" : ""}`}>{n.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{n.message}</p>
                      <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                        {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                      </p>
                    </div>
                    {!n.is_read && <div className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1.5" />}
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Bell className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">No notifications yet</p>
                <p className="text-xs text-muted-foreground/60 mt-0.5">Booking updates will appear here</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Active Bookings + Vehicles */}
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Upcoming Bookings</CardTitle>
              <CardDescription className="text-xs">Requests and confirmed parking</CardDescription>
            </CardHeader>
            <CardContent>
              {upcoming.length > 0 ? (
                <div className="space-y-2">
                  {upcoming.map((b) => (
                    <Link key={b.id} to="/bookings" className="flex min-w-0 flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl hover:bg-muted/50">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{b.parking_spaces?.name ?? "Parking space"}</p>
                        <p className="text-xs text-muted-foreground">{format(new Date(b.start_time), "d MMM, h:mm a")}</p>
                      </div>
                      <Badge variant={b.status === "pending" ? "secondary" : "default"} className="text-[10px] shrink-0">
                        {b.status === "pending" ? "Waiting" : "Confirmed"}
                      </Badge>
                    </Link>
                  ))}
                  <Button asChild variant="outline" size="sm" className="w-full h-9 rounded-xl mt-1">
                    <Link to="/bookings">View all</Link>
                  </Button>
                </div>
              ) : (
              <div className="text-center py-6">
                <Clock className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground mb-3">No upcoming bookings</p>
                <Button asChild size="sm" className="h-10 rounded-xl">
                  <Link to="/search">
                    <Search className="mr-2 h-4 w-4" />Find Parking
                  </Link>
                </Button>
              </div>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Favorite Spots</CardTitle>
              <CardDescription className="text-xs">Quick access to saved locations</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-6">
                <Heart className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground mb-3">No favorites yet</p>
                <Button variant="outline" asChild size="sm" className="h-10 rounded-xl">
                  <Link to="/search">
                    <MapPin className="mr-2 h-4 w-4" />Explore
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default Dashboard;
