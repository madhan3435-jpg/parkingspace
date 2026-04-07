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
import { formatDistanceToNow } from "date-fns";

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
  }, [user]);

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
    { icon: Calendar, title: "My Bookings", description: "View booking history", link: "/dashboard" },
    { icon: Car, title: "My Vehicles", description: "Manage saved vehicles", link: "/profile" },
    { icon: Heart, title: "Favorites", description: "Saved parking spots", link: "/search" },
  ];

  return (
    <MainLayout>
      <div className="container max-w-3xl py-6 px-5 space-y-6">
        {/* Welcome */}
        <div>
          <h1 className="text-2xl font-bold">
            Welcome, {user?.user_metadata?.full_name?.split(" ")[0] || "Driver"}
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
        <div className="grid sm:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Active Bookings</CardTitle>
              <CardDescription className="text-xs">Ongoing parking sessions</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-6">
                <Clock className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground mb-3">No active bookings</p>
                <Button asChild size="sm" className="h-10 rounded-xl">
                  <Link to="/search">
                    <Search className="mr-2 h-4 w-4" />Find Parking
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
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
