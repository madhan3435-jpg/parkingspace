import { Switch } from "@/components/ui/switch";
import { formatVehicleNumber } from "@/components/booking/VehicleDetails";
import { MonthlyPassSettings, MonthlySpace } from "@/components/owner/MonthlyPassSettings";
import { useAppSettings } from "@/hooks/useAppSettings";
import { VerifiedTick } from "@/components/VerifiedTick";
import { SpacePhotos } from "@/components/owner/SpacePhotos";
import { SpaceEdit } from "@/components/owner/SpaceEdit";
import { SpaceDetails, detailsMissing, detailsLine } from "@/components/owner/SpaceDetails";
import { carSizeLabel } from "@/lib/spaceDetails";
import { parkingImage } from "@/lib/spaceImages";
import { ViewPassButton } from "@/components/booking/BookingPass";
import { ExtensionMap, extensionUnpaid, fetchExtensions } from "@/lib/extensions";
import { formatRupees } from "@/lib/booking";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { rpc, tidyExpiredBookings } from "@/lib/rpc";
import { OwnerBookingStep } from "@/components/booking/OwnerBookingStep";
import { RateBooking } from "@/components/rating/RateBooking";
import { StarRating } from "@/components/rating/StarRating";
import {
  Plus,
  MapPin,
  IndianRupee,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  Bell,
  User,
  Car,
  Loader2,
  History,
  Phone,
  Timer,
  Mail,
  Trash2
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ParkingSpace {
  id: string;
  name: string;
  address: string;
  hourly_rate: number;
  monthly_enabled?: boolean | null;
  monthly_price?: number | null;
  monthly_car_price?: number | null;
  monthly_bike_price?: number | null;
  images?: string[] | null;
  latitude?: number | null;
  longitude?: number | null;
  is_available?: boolean | null;
  status: string;
  available_slots: number;
  total_slots: number;
  closed_from?: string | null;
  closed_until?: string | null;
  closed_for_vehicle?: string | null;
  description?: string | null;
  car_capacity?: number | null;
  bike_capacity?: number | null;
  is_covered?: boolean | null;
  space_kind?: string | null;
  max_car_size?: string | null;
  phone_visibility?: string | null;
}

interface Booking {
  id: string;
  booking_type?: "hourly" | "monthly" | null;
  vehicle_type?: string | null;
  vehicle_number?: string | null;
  /** Size of the car, as the Space Seeker said when asking */
  car_size?: string | null;
  for_self?: boolean | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  user_id: string;
  parking_space_id: string;
  start_time: string;
  end_time: string;
  hours: number;
  amount: number;
  total_amount: number;
  /** The listing price, when the Space Seeker offered a different one */
  listed_amount?: number | null;
  status: "pending" | "confirmed" | "active" | "completed" | "cancelled" | "rejected" | "expired";
  created_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  paid_at: string | null;
  hourly_total: number | null;
  fee_percent: number | null;
  is_free: boolean | null;
  billed_minutes: number | null;
  /** Average rating other Space Providers gave this Space Seeker */
  partner_rating?: { average: number; total: number } | null;
  partner_verified?: boolean;
  /** Stars this Space Provider already gave for this booking */
  my_rating?: number | null;
  parking_spaces: {
    name: string;
    address: string;
  };
  profiles: {
    full_name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
}

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  data: {
    booking_id?: string;
    parking_space_id?: string;
    amount?: number;
  };
}

interface DashboardStats {
  totalSpaces: number;
  activeSpaces: number;
  totalBookings: number;
  pendingBookings: number;
  totalEarnings: number;
}

/** The Space Seeker offered a different monthly price */
const isOffer = (b: Booking) =>
  b.booking_type === "monthly" && b.listed_amount != null && Number(b.listed_amount) !== Number(b.amount);

/** Accepted bookings that still need the owner: start, finish or collect money. */
const isNow = (b: Booking) =>
  b.status === "confirmed" ||
  b.status === "active" ||
  (b.status === "completed" && !b.paid_at && !b.is_free && Number(b.total_amount) > 0);

const OwnerDashboard = () => {
  const { user } = useAuth();
  const monthlyOnly = !useAppSettings().settings.hourlyEnabled;
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [removeSpace, setRemoveSpace] = useState<ParkingSpace | null>(null);
  const [removingSpaceId, setRemovingSpaceId] = useState<string | null>(null);
  const [spaces, setSpaces] = useState<ParkingSpace[]>([]);
  const [missingPhoneSpaceIds, setMissingPhoneSpaceIds] = useState<Set<string>>(new Set());
  const [spacesLoading, setSpacesLoading] = useState(true);
  const [spacesLoadError, setSpacesLoadError] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalSpaces: 0,
    activeSpaces: 0,
    totalBookings: 0,
    pendingBookings: 0,
    totalEarnings: 0,
  });
  const [loading, setLoading] = useState(true);
  const [updatingBooking, setUpdatingBooking] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    bookingId: string;
    action: 'confirm' | 'reject';
  }>({ open: false, bookingId: '', action: 'confirm' });
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [tab, setTab] = useState("pending");
  const [extensions, setExtensions] = useState<ExtensionMap>({});
  // Also "Now": a monthly extension that is approved but not collected yet
  const needsMe = (b: Booking) => isNow(b) || extensionUnpaid(extensions[b.id]);
  const tabChosen = useRef(false);

  // By account id, so coming back to the tab doesn't reload the page (and lose a half-typed code)
  useEffect(() => {
    if (!user) return;
    fetchData();
    return subscribeToNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Keep requests and parked cars up to date (e.g. a driver cancels)
  useEffect(() => {
    if (!user) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchBookings();
    }, 20000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const subscribeToNotifications = () => {
    const channel = supabase
      .channel('owner-notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user?.id}`,
        },
        (payload) => {
          const newNotification = payload.new as Notification;
          setNotifications((prev) => [newNotification, ...prev]);
          toast({
            title: newNotification.title,
            description: newNotification.message,
          });
          // Refresh bookings when new notification arrives
          fetchBookings();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchSpaces(), fetchBookings(), fetchNotifications()]);
    setLoading(false);
  };

  /** One-tap switch: stop or start new bookings for a space. Running passes are not touched. */
  const setTakingBookings = async (spaceId: string, on: boolean) => {
    setTogglingId(spaceId);
    const { error } = await supabase.from("parking_spaces").update({ is_available: on }).eq("id", spaceId);
    setTogglingId(null);
    if (error) {
      toast({ title: "Couldn't change it", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: on ? "Taking bookings again" : "Bookings switched off", description: on ? "Your space is back in search." : "Your space is hidden from search until you switch it on." });
    fetchSpaces();
  };

  const removeMySpace = async () => {
    if (!removeSpace) return;
    const target = removeSpace;
    setRemovingSpaceId(target.id);
    const { error } = await rpc("owner_remove_space", { _space_id: target.id });
    setRemovingSpaceId(null);
    if (error) {
      toast({
        title: "Couldn't remove this space",
        description: error.message || "Please finish or cancel all active bookings first.",
        variant: "destructive",
      });
      return;
    }
    setRemoveSpace(null);
    toast({
      title: "Space removed",
      description: "Your listing is now hidden. Your completed booking history is kept and TPS Team has been notified.",
    });
    await fetchSpaces();
    await fetchBookings();
  };

  const fetchSpaces = async () => {
    if (!user?.id) { setSpaces([]); setSpacesLoading(false); return; }
    setSpacesLoading(true);
    setSpacesLoadError(false);
    try {
      const { data: spacesData, error } = await supabase
        .from("parking_spaces")
        .select("id, owner_id, name, description, address, city_id, area_id, latitude, longitude, hourly_rate, total_slots, available_slots, amenities, images, status, is_covered, has_cctv, has_ev_charging, operating_hours_start, operating_hours_end, created_at, updated_at, parking_type, min_hourly_rate, max_hourly_rate, car_capacity, bike_capacity, parking_category, is_available, bike_rate, car_rate, heavy_vehicle_rate, heavy_vehicle_capacity, monthly_enabled, monthly_price, monthly_car_price, monthly_bike_price, closed_from, closed_until, closed_for_vehicle, space_kind, max_car_size, phone_visibility")
        .eq("owner_id", user.id)
        // Spaces removed by the admin are not shown here
        .is("deleted_at" as never, null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const loadedSpaces = (spacesData ?? []) as unknown as ParkingSpace[];
      setSpaces(loadedSpaces);
      // owner_phone is intentionally excluded from direct table reads; use the permission-checked RPC.
      const phoneChecks = await Promise.all(loadedSpaces.map(async (space) => {
        const { data: phone } = await rpc("get_owner_phone", { _parking_space_id: space.id });
        return [space.id, typeof phone !== "string" || !phone.trim()] as const;
      }));
      setMissingPhoneSpaceIds(new Set(phoneChecks.filter(([, missing]) => missing).map(([id]) => id)));
    } catch (error) {
      console.error("Could not load the owner's spaces:", error);
      setSpacesLoadError(true);
      toast({ title: "Couldn't load My Spaces", description: "Please check your connection and try again.", variant: "destructive" });
    } finally {
      setSpacesLoading(false);
    }
  };

  const fetchBookings = async () => {
    await tidyExpiredBookings();
    // Get owner's parking space IDs first
    const { data: spacesData } = await supabase
      .from("parking_spaces")
      .select("id")
      .eq("owner_id", user?.id);

    if (!spacesData || spacesData.length === 0) {
      setBookings([]);
      updateStats([], []);
      return;
    }

    const spaceIds = spacesData.map(s => s.id);

    // Fetch bookings for owner's spaces
    const { data: bookingsData, error } = await supabase
      .from("bookings")
      .select(`
        *,
        parking_spaces (name, address)
      `)
      .in("parking_space_id", spaceIds)
      .order("created_at", { ascending: false });

    if (bookingsData) {
      // Fetch user profiles separately
      // Driver details come from a database function: name always,
      // phone/email only after the owner has confirmed a booking.
      const { data: profilesData } = await rpc("get_my_booking_drivers");
      const profilesMap = new Map(
        ((profilesData ?? []) as { user_id: string; full_name: string | null; phone: string | null; email: string | null }[])
          .map(p => [p.user_id, p])
      );

      // Space Seeker ratings, and ratings this Space Provider already gave
      const userIds = [...new Set(bookingsData.map(b => b.user_id))];
      const [{ data: ratingRows }, { data: givenRows }, { data: verifiedRows }] = await Promise.all([
        rpc("get_car_partner_ratings", { _user_ids: userIds }),
        rpc("get_my_given_ratings"),
        rpc("get_verified_user_ids", { _user_ids: userIds }),
      ]);
      const verifiedSet = new Set((verifiedRows ?? []) as string[]);
      const ratingMap = new Map(((ratingRows ?? []) as { user_id: string; average: number; total: number }[]).map(r => [r.user_id, r]));
      const givenMap = new Map(((givenRows ?? []) as { booking_id: string; stars: number }[]).map(r => [r.booking_id, r.stars]));

      const bookingsWithProfiles = bookingsData.map(b => ({
        ...b,
        profiles: profilesMap.get(b.user_id) || null,
        partner_rating: ratingMap.get(b.user_id) || null,
        partner_verified: verifiedSet.has(b.user_id),
        my_rating: givenMap.get(b.id) ?? null,
      }));

      setBookings(bookingsWithProfiles as Booking[]);
      setExtensions(await fetchExtensions());
      updateStats(spacesData, bookingsWithProfiles as Booking[]);

      // Open on "Now" when a driver is on the way or parked and there are no new requests
      if (!tabChosen.current) {
        const list = bookingsWithProfiles as Booking[];
        if (!list.some(b => b.status === "pending") && list.some(isNow)) setTab("now");
        tabChosen.current = true;
      }
    }
  };

  const fetchNotifications = async () => {
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user?.id)
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(10);

    if (data) {
      setNotifications(data as Notification[]);
    }
  };

  const updateStats = (spacesData: any[], bookingsData: Booking[]) => {
    // Earnings = finished parking only (real amount after check-out)
    // Monthly passes count once the money is collected
    const confirmedBookings = bookingsData.filter(b =>
      b.booking_type === 'monthly' ? !!b.paid_at && (b.status === 'active' || b.status === 'completed') : b.status === 'completed');
    const pendingBookings = bookingsData.filter(b => b.status === 'pending');
    const totalEarnings = confirmedBookings.reduce((sum, b) => sum + Number(b.amount), 0);

    setStats({
      totalSpaces: spaces.length || spacesData.length,
      activeSpaces: spaces.filter(s => s.status === "approved").length,
      totalBookings: bookingsData.length,
      pendingBookings: pendingBookings.length,
      totalEarnings,
    });
  };

  const handleBookingAction = async (bookingId: string, action: 'confirm' | 'reject') => {
    setConfirmDialog({ open: true, bookingId, action });
  };

  const executeBookingAction = async () => {
    const { bookingId, action } = confirmDialog;
    setUpdatingBooking(bookingId);
    setConfirmDialog({ open: false, bookingId: '', action: 'confirm' });

    const { error } = action === "confirm"
      ? await rpc("accept_booking_request", { _booking_id: bookingId })
      : await rpc("reject_booking_request", { _booking_id: bookingId });

    if (error) {
      toast({
        title: "Error",
        description: `Failed to ${action} booking`,
        variant: "destructive",
      });
    } else {
      // Notifications are now handled by server-side trigger (notify_user_on_booking_status_change)

      toast({
        title: "Success",
        description: action === 'confirm'
          ? 'Accepted. Ask the Space Seeker for their code when they arrive (see the Now tab).'
          : 'Declined. The Space Seeker has been notified.',
      });
      fetchBookings();
    }

    setUpdatingBooking(null);
  };

  /** A monthly request where the Space Seeker offered a price below the listing price */
  const offerFor = (bookingId: string) => {
    const b = bookings.find((x) => x.id === bookingId);
    return b && isOffer(b) ? { offer: Number(b.total_amount), listed: Number(b.listed_amount) } : null;
  };

  const markNotificationRead = async (notificationId: string) => {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId);

    setNotifications(prev => prev.filter(n => n.id !== notificationId));
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
      case "confirmed":
        return <Badge className="bg-success text-success-foreground">
          {status === "approved" ? "Approved" : "Confirmed"}
        </Badge>;
      case "pending":
        return <Badge variant="secondary">Pending</Badge>;
      case "active":
        return <Badge className="bg-blue-600 text-white">Parked</Badge>;
      case "completed":
        return <Badge variant="outline">Completed</Badge>;
      case "rejected":
      case "expired":
      case "cancelled":
        return <Badge variant="destructive">
          {status === "rejected" ? "Declined" : status === "expired" ? "Expired" : "Cancelled"}
        </Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  const statCards = [
    {
      title: "Total Spaces",
      value: stats.totalSpaces,
      icon: MapPin,
      color: "text-primary",
    },
    {
      title: "Pending Bookings",
      value: stats.pendingBookings,
      icon: Clock,
      color: "text-orange-500",
    },
    {
      title: "Total Bookings",
      value: stats.totalBookings,
      icon: Calendar,
      color: "text-primary",
    },
    {
      title: "Total Earnings",
      value: `₹${stats.totalEarnings}`,
      icon: IndianRupee,
      color: "text-success",
    },
  ];

  return (
    <MainLayout>
      <div className="container py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">Space Provider Dashboard</h1>
            <p className="text-muted-foreground text-sm sm:text-base">
              Manage your parking spaces and bookings
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
            {notifications.length > 0 && (
              <Badge variant="destructive" className="gap-1 text-xs">
                <Bell className="h-3 w-3" />
                {notifications.length}
              </Badge>
            )}
            <Button asChild size="sm" className="flex-1 sm:flex-none">
              <Link to="/owner/spaces/new">
                <Plus className="mr-1.5 h-4 w-4" />
                <span className="sm:inline">Add Space</span>
              </Link>
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 mb-6 sm:mb-8">
          {statCards.map((stat) => (
            <Card key={stat.title}>
              <CardContent className="p-3 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] sm:text-sm text-muted-foreground mb-0.5 sm:mb-1">{stat.title}</p>
                    <p className="text-lg sm:text-2xl font-bold">{stat.value}</p>
                  </div>
                  <div className={`h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-muted flex items-center justify-center shrink-0 ${stat.color}`}>
                    <stat.icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <MonthlyPassSettings spaces={spaces as unknown as MonthlySpace[]} onSaved={fetchData} />

        {/* Notifications */}
        {notifications.length > 0 && (
          <Card className="mb-6 sm:mb-8 border-orange-500/50 bg-orange-500/5">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Bell className="h-4 w-4 sm:h-5 sm:w-5 text-orange-500" />
                New Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="space-y-2 sm:space-y-3">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className="flex items-start sm:items-center justify-between gap-2 p-2 sm:p-3 bg-background rounded-lg border"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm sm:text-base">{notification.title}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground truncate">{notification.message}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-xs h-7 px-2"
                      onClick={() => markNotificationRead(notification.id)}
                    >
                      Dismiss
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Bookings Tabs */}
        <Tabs value={tab} onValueChange={setTab} className="mb-6 sm:mb-8">
          <TabsList className="w-full grid grid-cols-3 h-9 sm:h-10">
            <TabsTrigger value="pending" className="text-xs sm:text-sm gap-1 sm:gap-2">
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Requests</span>
              {stats.pendingBookings > 0 && (
                <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-[10px]">
                  {stats.pendingBookings}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="now" className="text-xs sm:text-sm gap-1 sm:gap-2">
              <Timer className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Now</span>
              {bookings.filter(needsMe).length > 0 && (
                <Badge className="ml-1 h-5 px-1.5 text-[10px] bg-blue-600 text-white">
                  {bookings.filter(needsMe).length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs sm:text-sm gap-1 sm:gap-2">
              <History className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>History</span>
            </TabsTrigger>
          </TabsList>

          {/* Pending Bookings */}
          <TabsContent value="pending">
            <Card>
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
                  Pending Requests
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Review and confirm booking requests
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                {loading ? (
                  <div className="text-center py-8 sm:py-12">
                    <Loader2 className="h-6 w-6 sm:h-8 sm:w-8 animate-spin mx-auto mb-3 sm:mb-4 text-primary" />
                    <p className="text-muted-foreground text-sm">Loading...</p>
                  </div>
                ) : bookings.filter(b => b.status === 'pending').length === 0 ? (
                  <div className="text-center py-8 sm:py-12">
                    <CheckCircle className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 text-success opacity-50" />
                    <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">All Caught Up!</h3>
                    <p className="text-muted-foreground text-xs sm:text-sm">
                      No pending booking requests
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {bookings.filter(b => b.status === 'pending').map((booking) => (
                      <BookingCard
                        key={booking.id}
                        booking={booking}
                        formatDateTime={formatDateTime}
                        getStatusBadge={getStatusBadge}
                        updatingBooking={updatingBooking}
                        handleBookingAction={handleBookingAction}
                        showActions
                        onViewDetails={setSelectedBooking}
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Accepted bookings: check-in, parked, collect payment */}
          <TabsContent value="now">
            {loading ? (
              <div className="text-center py-12">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              </div>
            ) : bookings.filter(needsMe).length === 0 ? (
              <Card>
                <CardContent className="text-center py-10">
                  <Car className="h-10 w-10 mx-auto mb-3 text-muted-foreground opacity-50" />
                  <h3 className="font-semibold mb-1 text-sm sm:text-base">No cars right now</h3>
                  <p className="text-muted-foreground text-xs sm:text-sm">
                    Accepted bookings show up here so you can start and finish parking.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {bookings
                  .filter(needsMe)
                  .sort((a, b) => a.start_time.localeCompare(b.start_time))
                  .map((booking) => (
                    <OwnerBookingStep key={booking.id} booking={booking} onChanged={fetchBookings} extension={extensions[booking.id] ?? null} />
                  ))}
              </div>
            )}
          </TabsContent>

          {/* Booking History */}
          <TabsContent value="history">
            <Card>
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <History className="h-4 w-4 sm:h-5 sm:w-5" />
                  Booking History
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Past bookings on your spaces
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                {loading ? (
                  <div className="text-center py-8 sm:py-12">
                    <Loader2 className="h-6 w-6 sm:h-8 sm:w-8 animate-spin mx-auto mb-3 sm:mb-4 text-primary" />
                    <p className="text-muted-foreground text-sm">Loading...</p>
                  </div>
                ) : bookings.filter(b => b.status !== 'pending' && !needsMe(b)).length === 0 ? (
                  <div className="text-center py-8 sm:py-12">
                    <Calendar className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 text-muted-foreground opacity-50" />
                    <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">No History Yet</h3>
                    <p className="text-muted-foreground text-xs sm:text-sm">
                      Finished and cancelled bookings will appear here
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {bookings.filter(b => b.status !== 'pending' && !needsMe(b)).map((booking) => (
                      <BookingCard
                        key={booking.id}
                        booking={booking}
                        formatDateTime={formatDateTime}
                        getStatusBadge={getStatusBadge}
                        updatingBooking={updatingBooking}
                        handleBookingAction={handleBookingAction}
                        showActions={false}
                        onViewDetails={setSelectedBooking}
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Parking Spaces */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
            <div>
              <CardTitle className="text-base sm:text-lg">My Spaces</CardTitle>
              <CardDescription className="text-xs sm:text-sm">Your listed parking spaces</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            {spacesLoading ? (
              <div className="text-center py-8 sm:py-12">
                <Loader2 className="h-6 w-6 sm:h-8 sm:w-8 animate-spin mx-auto mb-3 sm:mb-4 text-primary" />
                <p className="text-muted-foreground text-sm">Loading...</p>
              </div>
            ) : spacesLoadError ? (
              <div className="text-center py-8 sm:py-12">
                <p className="text-sm text-muted-foreground">We couldn't load your spaces. Please refresh and try again.</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={fetchSpaces}>Try again</Button>
              </div>
            ) : spaces.length === 0 ? (
              <div className="text-center py-8 sm:py-12">
                <MapPin className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 text-muted-foreground opacity-50" />
                <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">No Spaces Yet</h3>
                <p className="text-muted-foreground text-xs sm:text-sm mb-3 sm:mb-4">
                  Start earning by listing your first parking space
                </p>
                <Button asChild size="sm">
                  <Link to="/owner/spaces/new">
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add Space
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-2 sm:space-y-3">
                {spaces.slice(0, 5).map((space) => (
                  <div key={space.id} className="border rounded-lg p-2.5 sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
                      <div className="h-9 w-9 sm:h-12 sm:w-12 bg-muted rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
                        <img src={parkingImage(space.images, space.car_capacity, space.bike_capacity)} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm sm:text-base truncate">{space.name}</h4>
                        <p className="text-xs sm:text-sm text-muted-foreground truncate">{space.address}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="font-medium text-sm">
                          {monthlyOnly
                            ? (space.monthly_enabled && (Number(space.monthly_car_price) > 0 || Number(space.monthly_bike_price) > 0)
                                ? [Number(space.monthly_car_price) > 0 ? `Car ₹${Number(space.monthly_car_price).toLocaleString("en-IN")}` : "", Number(space.monthly_bike_price) > 0 ? `Bike ₹${Number(space.monthly_bike_price).toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ") + " / 30 days"
                                : "No price yet")
                            : `₹${space.hourly_rate}/hr`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {space.available_slots}/{space.total_slots} slots
                        </p>
                      </div>
                      {getStatusBadge(space.status)}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t pt-3">
                    <p className="min-w-0 text-sm text-muted-foreground">
                      {space.total_slots} slot{space.total_slots === 1 ? "" : "s"} ·{" "}
                      {(space.car_capacity ?? 0) > 0 && (space.bike_capacity ?? 0) > 0
                        ? "cars and bikes"
                        : (space.bike_capacity ?? 0) > 0 ? "bikes only" : "cars only"}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <SpaceEdit space={space} onSaved={() => { fetchSpaces(); fetchBookings(); }} />
                      <Button type="button" size="sm" variant="outline" className="h-9 text-destructive hover:text-destructive" onClick={() => setRemoveSpace(space)} aria-label={`Remove ${space.name}`}>
                        <Trash2 className="h-4 w-4 mr-1" /> Remove
                      </Button>
                    </div>
                  </div>
                  {user && (
                    <div className="mt-3 flex justify-end border-t pt-3">
                      <SpacePhotos space={space} userId={user.id} onSaved={fetchSpaces} />
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3">
                    <p className={`text-sm ${detailsMissing(space) ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                      {detailsMissing(space)
                        ? "Tell Space Seekers more: kind of space, covered or not, car size."
                        : detailsLine(space)}
                    </p>
                    <SpaceDetails space={space} onSaved={fetchSpaces} />
                  </div>
                  {missingPhoneSpaceIds.has(space.id) && (
                    <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                      <p className="font-medium text-amber-800 dark:text-amber-300">Please add a mobile number</p>
                      <p className="mt-1 text-muted-foreground">Your existing listing will not be suspended because this number is missing. Tap Edit above and add a valid mobile number so Space Seekers can contact you.</p>
                    </div>
                  )}
                  {space.status === "approved" && (
                    <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">Taking bookings</p>
                        <p className={`text-xs ${space.is_available === false ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                          {space.is_available === false
                            ? "Off: hidden from search, no new requests. Running passes continue."
                            : "On: Space Seekers can find this space and ask for a pass."}
                        </p>
                      </div>
                      <Switch
                        checked={space.is_available !== false}
                        disabled={togglingId === space.id}
                        onCheckedChange={(on) => setTakingBookings(space.id, on)}
                        aria-label={`Taking bookings at ${space.name}`}
                      />
                    </div>
                  )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog open={confirmDialog.open} onOpenChange={(open) => 
        setConfirmDialog(prev => ({ ...prev, open }))
      }>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmDialog.action === 'confirm'
                ? (offerFor(confirmDialog.bookingId)
                    ? `Accept ${formatRupees(offerFor(confirmDialog.bookingId)!.offer)} for the month?`
                    : 'Accept this booking?')
                : 'Decline this booking?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDialog.action === 'confirm' && offerFor(confirmDialog.bookingId)
                ? `Your price is ${formatRupees(offerFor(confirmDialog.bookingId)!.listed)}. If you accept, the pass costs ${formatRupees(offerFor(confirmDialog.bookingId)!.offer)}. The Space Seeker gets a 4-digit code for the first day.`
                : confirmDialog.action === 'confirm' 
                ? 'TPS Team verification is coming soon. After booking, both parties must check the vehicle and parking details and confirm. The arrival OTP appears only after both confirm.'
                : 'The Space Seeker will be told you can\'t take this booking.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={executeBookingAction}>
              {confirmDialog.action === 'confirm' ? 'Accept' : 'Decline'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!removeSpace} onOpenChange={(open) => { if (!open && !removingSpaceId) setRemoveSpace(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{removeSpace?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This hides your parking space from customers. Your completed bookings, ratings and chats will be kept, and TPS Team will be notified. You cannot remove it while any booking is pending, confirmed or active. Contact TPS Team if you need it restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!removingSpaceId}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void removeMySpace(); }} disabled={!!removingSpaceId} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {removingSpaceId ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Remove space
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Booking Detail Dialog */}
      <BookingDetailDialog
        booking={selectedBooking}
        open={!!selectedBooking}
        onClose={() => setSelectedBooking(null)}
        getStatusBadge={getStatusBadge}
      />
    </MainLayout>
  );
};

// Booking Detail Dialog
const BookingDetailDialog = ({
  booking,
  open,
  onClose,
  getStatusBadge,
}: {
  booking: Booking | null;
  open: boolean;
  onClose: () => void;
  getStatusBadge: (status: string) => JSX.Element;
}) => {
  if (!booking) return null;

  const formatFull = (d: string) =>
    new Date(d).toLocaleString("en-IN", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Car className="h-5 w-5 text-primary" />
            Booking Details
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Status & Amount */}
          <div className="flex items-center justify-between">
            {getStatusBadge(booking.status)}
            <span className="text-xl font-bold text-primary">₹{booking.amount}</span>
          </div>

          <Separator />

          {/* Parking Space */}
          <div>
            <p className="text-xs text-muted-foreground mb-1">Parking Space</p>
            <p className="font-semibold text-sm">{booking.parking_spaces?.name}</p>
            <p className="text-xs text-muted-foreground">{booking.parking_spaces?.address}</p>
          </div>

          <Separator />

          {/* Customer Info */}
          <div>
            <p className="text-xs text-muted-foreground mb-2">Customer Details</p>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <User className="h-4 w-4 text-muted-foreground" />
                <span>{booking.profiles?.full_name || "Unknown"}</span>
                <VerifiedTick show={booking.partner_verified} />
              </div>
              {booking.vehicle_number && (
                <div className="flex items-center gap-2 text-sm">
                  <Car className="h-4 w-4 text-muted-foreground" />
                  <span className="rounded-md border-2 border-foreground/80 px-1.5 py-0.5 text-xs font-bold tracking-wider">
                    {booking.vehicle_type === "bike" ? "Bike" : carSizeLabel(booking.car_size) ?? "Car"} · {formatVehicleNumber(booking.vehicle_number)}
                  </span>
                </div>
              )}
              {booking.for_self === false && booking.driver_name && (
                <p className="text-sm">
                  Parking: <b>{booking.driver_name}</b> (friend or family)
                  {booking.driver_phone && (booking.status === 'confirmed' || booking.status === 'active') && (
                    <> · <a href={`tel:${booking.driver_phone}`} className="text-primary hover:underline">{booking.driver_phone}</a></>
                  )}
                </p>
              )}
              {booking.profiles?.phone && (booking.status === 'confirmed' || booking.status === 'active') ? (
                <a
                  href={`tel:${booking.profiles.phone}`}
                  className="flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <Phone className="h-4 w-4" />
                  <span>{booking.profiles.phone}</span>
                </a>
              ) : booking.profiles?.phone ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="h-4 w-4" />
                  <span>{booking.profiles.phone.slice(0, -4).replace(/./g, '•') + booking.profiles.phone.slice(-4)}</span>
                </div>
              ) : null}
              {booking.profiles?.email && (
                <a
                  href={`mailto:${booking.profiles.email}`}
                  className="flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <Mail className="h-4 w-4" />
                  <span>{booking.profiles.email}</span>
                </a>
              )}
            </div>
          </div>

          <Separator />

          {/* Timing */}
          <div>
            <p className="text-xs text-muted-foreground mb-2">Schedule</p>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Start</p>
                <p className="font-medium">{formatFull(booking.start_time)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">End</p>
                <p className="font-medium">{formatFull(booking.end_time)}</p>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{booking.booking_type === "monthly" ? "Monthly pass (30 days)" : `Duration: ${booking.hours} hour${booking.hours > 1 ? "s" : ""}`}</span>
            </div>
          </div>

          <Separator />

          {/* Payment */}
          <div>
            <p className="text-xs text-muted-foreground mb-2">Payment Summary</p>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount</span>
                <span>₹{booking.amount}</span>
              </div>
              {booking.total_amount !== booking.amount && (
                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span>₹{booking.total_amount}</span>
                </div>
              )}
              {isOffer(booking) && booking.status === "pending" && (
                <p className="text-xs text-muted-foreground">
                  The Space Seeker's offer. Your price is {formatRupees(Number(booking.listed_amount))}.
                </p>
              )}
            </div>
          </div>

          {["confirmed", "active", "completed"].includes(booking.status) && (
            <ViewPassButton bookingId={booking.id} className="h-11 w-full" />
          )}

          {/* Booking meta */}
          <div className="text-[10px] text-muted-foreground text-right">
            Booked on {new Date(booking.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
            <br />
            ID: {booking.id.slice(0, 8)}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// Booking Card Component for mobile-optimized display
interface BookingCardProps {
  booking: Booking;
  formatDateTime: (date: string) => string;
  getStatusBadge: (status: string) => JSX.Element;
  updatingBooking: string | null;
  handleBookingAction: (id: string, action: "confirm" | "reject") => void;
  showActions: boolean;
  onViewDetails?: (booking: Booking) => void;
}

const BookingCard = ({
  booking,
  formatDateTime,
  getStatusBadge,
  updatingBooking,
  handleBookingAction,
  showActions,
  onViewDetails,
}: BookingCardProps) => {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil((new Date(booking.created_at).getTime() + 15 * 60 * 1000 - Date.now()) / 1000))
  );

  useEffect(() => {
    if (booking.status !== "pending") return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil(
      (new Date(booking.created_at).getTime() + 15 * 60 * 1000 - Date.now()) / 1000
    )));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [booking.created_at, booking.status]);

  return (
    <div
      className={`p-3 sm:p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors ${
        booking.status === "pending" ? "border-orange-500/50 bg-orange-500/5" : ""
      }`}
      onClick={() => onViewDetails?.(booking)}
    >
      {/* Header: Space name + Status + Amount */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Car className="h-4 w-4 text-primary shrink-0" />
          <span className="font-semibold text-sm sm:text-base truncate">
            {booking.parking_spaces?.name}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {getStatusBadge(booking.status)}
          <span className="font-bold text-primary text-sm sm:text-base">₹{booking.amount}</span>
        </div>
      </div>

      {/* User Info */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2 text-xs sm:text-sm">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <User className="h-3.5 w-3.5" />
          <span className="font-medium">{booking.profiles?.full_name || "Unknown"}</span>
          <VerifiedTick show={booking.partner_verified} />
          {booking.partner_rating ? (
            <span className="inline-flex items-center gap-1 text-xs">
              <StarRating value={booking.partner_rating.average} size="sm" />
              {booking.partner_rating.average} ({booking.partner_rating.total})
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">No ratings yet</span>
          )}
        </div>
        {booking.profiles?.phone && (booking.status === 'confirmed' || booking.status === 'active') && (
          <a href={`tel:${booking.profiles.phone}`} className="flex items-center gap-1 text-primary hover:underline">
            <Phone className="h-3 w-3" />
            <span className="text-xs">{booking.profiles.phone}</span>
          </a>
        )}
      </div>

      {(booking.vehicle_number || (isOffer(booking) && booking.status === "pending")) && (
        <div className="flex flex-wrap items-center gap-2 mb-2">
          {booking.vehicle_number && (
            <span className="rounded-md border-2 border-foreground/80 px-1.5 py-0.5 text-xs font-bold tracking-wider">
              {booking.vehicle_type === "bike" ? "Bike" : carSizeLabel(booking.car_size) ?? "Car"} · {formatVehicleNumber(booking.vehicle_number)}
            </span>
          )}
          {isOffer(booking) && booking.status === "pending" && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              Offers {formatRupees(Number(booking.amount))} · your price {formatRupees(Number(booking.listed_amount))}
            </span>
          )}
        </div>
      )}

      {/* Time Info */}
      <div className="text-xs text-muted-foreground mb-2 space-y-0.5">
        <div className="flex items-center gap-1">
          <Clock className="h-3 w-3" />
          <span>
            {booking.booking_type === "monthly" ? "Monthly" : `${booking.hours}hr`} • {new Date(booking.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
          </span>
        </div>
        <div className="pl-4 text-[10px] sm:text-xs">
          {new Date(booking.start_time).toLocaleString("en-IN", {
            dateStyle: "short",
            timeStyle: "short",
          })}
          <span className="mx-1">→</span>
          {new Date(booking.end_time).toLocaleString("en-IN", {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </div>
      </div>

      {/* Rate the Space Seeker after a finished, paid booking */}
      {(booking.status === "completed" && (booking.paid_at || booking.is_free || Number(booking.total_amount) === 0)
        || (booking.booking_type === "monthly" && booking.status === "active" && !!booking.paid_at)) && (
        <div className="pt-3 mt-1 border-t">
          <RateBooking bookingId={booking.id} title="Rate this Space Seeker" given={booking.my_rating} />
        </div>
      )}

      {booking.status === "pending" && (
        <p className="mb-2 text-xs font-medium text-amber-700 dark:text-amber-400">
          Respond within {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} minutes
        </p>
      )}

      {/* Actions */}
      {showActions && booking.status === "pending" && (
        <div className="flex gap-2 pt-2 border-t" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            className="flex-1 h-8 text-xs sm:text-sm"
            onClick={() => handleBookingAction(booking.id, "confirm")}
            disabled={updatingBooking === booking.id}
          >
            {updatingBooking === booking.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <>
                <CheckCircle className="h-3.5 w-3.5 mr-1" />
                Accept
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 h-8 text-xs sm:text-sm"
            onClick={() => handleBookingAction(booking.id, "reject")}
            disabled={updatingBooking === booking.id}
          >
            <XCircle className="h-3.5 w-3.5 mr-1" />
            Decline
          </Button>
        </div>
      )}
    </div>
  );
};

export default OwnerDashboard;