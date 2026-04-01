import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { 
  MapPin, 
  Calendar, 
  Car, 
  Heart, 
  Clock, 
  Search,
  ChevronRight,
  Plus,
  Bell,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

interface BookingDetail {
  id: string;
  start_time: string;
  end_time: string;
  hours: number;
  amount: number;
  total_amount: number;
  status: string;
  created_at: string;
  parking_spaces: { name: string; address: string } | null;
}

const Dashboard = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState<BookingDetail | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  useEffect(() => {
    if (user) {
      fetchNotifications();
      
      // Subscribe to realtime notifications
      const channel = supabase
        .channel('user-notifications')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            setNotifications((prev) => [payload.new as Notification, ...prev].slice(0, 5));
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user]);

  // Auto-open booking detail from URL param (e.g., from notification click)
  useEffect(() => {
    const bookingId = searchParams.get("booking");
    if (bookingId && user) {
      openBookingDetail(bookingId);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user]);

  const openBookingDetail = useCallback(async (bookingId: string) => {
    setBookingLoading(true);
    setBookingModalOpen(true);
    const { data } = await supabase
      .from("bookings")
      .select("id, start_time, end_time, hours, amount, total_amount, status, created_at, parking_spaces(name, address)")
      .eq("id", bookingId)
      .single();
    if (data) setSelectedBooking(data as unknown as BookingDetail);
    setBookingLoading(false);
  }, []);

  const fetchNotifications = async () => {
    if (!user) return;
    
    setLoadingNotifications(true);
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5);

    if (!error && data) {
      setNotifications(data);
    }
    setLoadingNotifications(false);
  };

  const markAsRead = async (notificationId: string) => {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId);
    
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
    );
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "booking_confirmed":
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "booking_rejected":
      case "booking_cancelled":
        return <XCircle className="h-5 w-5 text-red-500" />;
      case "booking_update":
        return <AlertCircle className="h-5 w-5 text-amber-500" />;
      default:
        return <Bell className="h-5 w-5 text-primary" />;
    }
  };

  const quickActions = [
    {
      icon: Search,
      title: "Find Parking",
      description: "Search for parking near you",
      link: "/search",
      variant: "default" as const,
    },
    {
      icon: Calendar,
      title: "My Bookings",
      description: "View your booking history",
      link: "/bookings",
      variant: "outline" as const,
    },
    {
      icon: Car,
      title: "My Vehicles",
      description: "Manage your saved vehicles",
      link: "/vehicles",
      variant: "outline" as const,
    },
    {
      icon: Heart,
      title: "Favorites",
      description: "Your saved parking spots",
      link: "/favorites",
      variant: "outline" as const,
    },
  ];

  return (
    <MainLayout>
      <div className="container py-8">
        {/* Welcome Section */}
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">
            Welcome back, {user?.user_metadata?.full_name?.split(" ")[0] || "Driver"}!
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Find and book your perfect parking spot today.
          </p>
        </div>

        {/* Notifications Section */}
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base sm:text-lg">Notifications</CardTitle>
                <CardDescription className="text-xs sm:text-sm">Latest updates on your bookings</CardDescription>
              </div>
            </div>
            {notifications.filter(n => !n.is_read).length > 0 && (
              <Badge variant="default" className="text-xs">
                {notifications.filter(n => !n.is_read).length} new
              </Badge>
            )}
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            {loadingNotifications ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : notifications.length > 0 ? (
              <div className="space-y-3">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      notification.is_read ? "bg-background" : "bg-primary/5 border-primary/20"
                    }`}
                    onClick={() => markAsRead(notification.id)}
                  >
                    {getNotificationIcon(notification.type)}
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${!notification.is_read ? "font-medium" : ""}`}>
                        {notification.title}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {notification.message}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                      </p>
                    </div>
                    {!notification.is_read && (
                      <div className="h-2 w-2 rounded-full bg-primary shrink-0 mt-2" />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                <Bell className="h-10 w-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No notifications yet</p>
                <p className="text-xs mt-1">You'll see booking updates here</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          {quickActions.map((action) => (
            <Link key={action.title} to={action.link}>
              <Card className="h-full hover:shadow-card transition-shadow cursor-pointer group">
                <CardContent className="p-3 sm:p-6">
                  <div className="flex items-start justify-between">
                    <div className="h-8 w-8 sm:h-10 sm:w-10 bg-primary/10 rounded-lg flex items-center justify-center mb-2 sm:mb-4">
                      <action.icon className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    </div>
                    <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                  <h3 className="font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 truncate">{action.title}</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">{action.description}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Active Bookings Section */}
        <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
              <div>
                <CardTitle className="text-base sm:text-lg">Active Bookings</CardTitle>
                <CardDescription className="text-xs sm:text-sm">Your ongoing parking sessions</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild className="text-xs sm:text-sm">
                <Link to="/bookings">View All</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="text-center py-6 sm:py-8 text-muted-foreground">
                <Clock className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 opacity-50" />
                <p className="mb-3 sm:mb-4 text-sm sm:text-base">No active bookings</p>
                <Button asChild size="sm" className="h-9">
                  <Link to="/search">
                    <Search className="mr-2 h-4 w-4" />
                    Find Parking
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
              <div>
                <CardTitle className="text-base sm:text-lg">My Vehicles</CardTitle>
                <CardDescription className="text-xs sm:text-sm">Quick booking with saved vehicles</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild className="text-xs sm:text-sm">
                <Link to="/vehicles">Manage</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="text-center py-6 sm:py-8 text-muted-foreground">
                <Car className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 opacity-50" />
                <p className="mb-3 sm:mb-4 text-sm sm:text-base">No vehicles added yet</p>
                <Button variant="outline" asChild size="sm" className="h-9">
                  <Link to="/vehicles">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Vehicle
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Favorites */}
        <Card className="mt-4 sm:mt-6">
          <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
            <div>
              <CardTitle className="text-base sm:text-lg">Favorite Spots</CardTitle>
              <CardDescription className="text-xs sm:text-sm">Quick access to your saved parking locations</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="text-xs sm:text-sm">
              <Link to="/favorites">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="text-center py-6 sm:py-8 text-muted-foreground">
              <Heart className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 opacity-50" />
              <p className="mb-3 sm:mb-4 text-sm sm:text-base">No favorites yet. Save spots you love for quick access!</p>
              <Button variant="outline" asChild size="sm" className="h-9">
                <Link to="/search">
                  <MapPin className="mr-2 h-4 w-4" />
                  Explore Parking
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Booking Detail Modal */}
      <Dialog open={bookingModalOpen} onOpenChange={setBookingModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg">Booking Details</DialogTitle>
          </DialogHeader>
          {bookingLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : selectedBooking ? (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-muted/50">
                <p className="font-semibold text-sm">{selectedBooking.parking_spaces?.name || "Parking Space"}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{selectedBooking.parking_spaces?.address}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge variant={selectedBooking.status === "confirmed" ? "default" : selectedBooking.status === "cancelled" ? "destructive" : "secondary"} className="mt-1 text-xs">
                    {selectedBooking.status}
                  </Badge>
                </div>
                <div className="p-3 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground">Amount</p>
                  <p className="font-bold text-sm mt-1">₹{selectedBooking.total_amount}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground">Start</p>
                  <p className="text-xs font-medium mt-1">{format(new Date(selectedBooking.start_time), "dd MMM, hh:mm a")}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground">End</p>
                  <p className="text-xs font-medium mt-1">{format(new Date(selectedBooking.end_time), "dd MMM, hh:mm a")}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground">Duration</p>
                  <p className="text-sm font-medium mt-1">{selectedBooking.hours} hr{selectedBooking.hours > 1 ? "s" : ""}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground">Booked</p>
                  <p className="text-xs font-medium mt-1">{format(new Date(selectedBooking.created_at), "dd MMM yyyy")}</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">Booking not found</p>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default Dashboard;
