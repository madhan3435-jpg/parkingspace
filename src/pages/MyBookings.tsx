import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { rpc, tidyExpiredBookings } from "@/lib/rpc";
import { Calendar, Clock, MapPin, Phone, Navigation, Loader2, Search, IndianRupee, XCircle, Car } from "lucide-react";

type Status = "pending" | "confirmed" | "active" | "completed" | "cancelled";

interface Booking {
  id: string;
  start_time: string;
  end_time: string;
  hours: number;
  amount: number;
  platform_fee: number | null;
  total_amount: number;
  status: Status;
  vehicle_count: number | null;
  parking_space_id: string;
  parking_spaces: { id: string; name: string; address: string; latitude: number; longitude: number } | null;
}

const STATUS_STYLE: Record<Status, { label: string; className: string }> = {
  pending: { label: "Waiting for owner", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  confirmed: { label: "Confirmed", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  active: { label: "Active", className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30" },
  completed: { label: "Completed", className: "bg-muted text-muted-foreground border-border" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive border-destructive/30" },
};

const isCurrent = (b: Booking) => ["pending", "confirmed", "active"].includes(b.status);

const MyBookings = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [phones, setPhones] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    await tidyExpiredBookings();
    const { data, error } = await supabase
      .from("bookings")
      .select("id, start_time, end_time, hours, amount, platform_fee, total_amount, status, vehicle_count, parking_space_id, parking_spaces (id, name, address, latitude, longitude)")
      .eq("user_id", user.id)
      .order("start_time", { ascending: false })
      .limit(100);

    if (error) {
      toast({ title: "Couldn't load bookings", description: error.message, variant: "destructive" });
    } else {
      const list = (data ?? []) as unknown as Booking[];
      setBookings(list);
      // Owner phone is only shared once the owner has confirmed
      const confirmedSpaces = [...new Set(list.filter((b) => b.status === "confirmed" || b.status === "active").map((b) => b.parking_space_id))];
      const entries = await Promise.all(
        confirmedSpaces.map(async (id) => {
          const { data: phone } = await rpc("get_owner_phone", { _parking_space_id: id });
          return [id, (phone as string | null) ?? null] as const;
        }),
      );
      setPhones(Object.fromEntries(entries));
    }
    setLoading(false);
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const cancelBooking = async () => {
    if (!cancelId) return;
    setCancelling(true);
    const { error } = await supabase.from("bookings").update({ status: "cancelled" }).eq("id", cancelId);
    setCancelling(false);
    setCancelId(null);
    if (error) {
      toast({ title: "Couldn't cancel", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Booking cancelled", description: "The slot has been released." });
      load();
    }
  };

  const current = bookings.filter(isCurrent).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const past = bookings.filter((b) => !isCurrent(b));

  const renderList = (list: Booking[], empty: string) =>
    list.length === 0 ? (
      <div className="text-center py-14">
        <Calendar className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground mb-4">{empty}</p>
        <Button asChild size="sm" className="h-10 rounded-xl">
          <Link to="/search"><Search className="mr-2 h-4 w-4" />Find Parking</Link>
        </Button>
      </div>
    ) : (
      <div className="space-y-3">
        {list.map((b) => {
          const space = b.parking_spaces;
          const style = STATUS_STYLE[b.status];
          const phone = phones[b.parking_space_id];
          const canCancel = b.status === "pending" || (b.status === "confirmed" && new Date(b.start_time) > new Date());
          return (
            <Card key={b.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {space ? (
                      <Link to={`/parking/${space.id}`} className="font-semibold hover:text-primary line-clamp-1">
                        {space.name}
                      </Link>
                    ) : (
                      <p className="font-semibold text-muted-foreground">Listing no longer available</p>
                    )}
                    {space?.address && (
                      <p className="text-xs text-muted-foreground flex items-start gap-1 mt-0.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 mt-px" />
                        <span className="line-clamp-2">{space.address}</span>
                      </p>
                    )}
                  </div>
                  <Badge variant="outline" className={`shrink-0 ${style.className}`}>{style.label}</Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    {format(new Date(b.start_time), "d MMM yyyy")}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    {format(new Date(b.start_time), "h:mm a")} – {format(new Date(b.end_time), "h:mm a")}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Car className="h-4 w-4 text-muted-foreground" />
                    {b.vehicle_count ?? 1} vehicle{(b.vehicle_count ?? 1) > 1 ? "s" : ""} · {b.hours}h
                  </div>
                  <div className="flex items-center gap-0.5 font-semibold">
                    <IndianRupee className="h-4 w-4" />{Number(b.total_amount)}
                  </div>
                </div>

                {b.status === "pending" && (
                  <p className="text-xs text-muted-foreground">
                    The owner will confirm soon. Their phone number appears here once confirmed.
                  </p>
                )}

                {(b.status === "confirmed" || b.status === "active" || canCancel) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(b.status === "confirmed" || b.status === "active") && phone && (
                      <Button asChild size="sm" variant="outline" className="h-9 rounded-lg">
                        <a href={`tel:${phone}`}><Phone className="mr-1.5 h-4 w-4" />Call owner</a>
                      </Button>
                    )}
                    {(b.status === "confirmed" || b.status === "active") && space && (
                      <Button asChild size="sm" variant="outline" className="h-9 rounded-lg">
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${space.latitude},${space.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Navigation className="mr-1.5 h-4 w-4" />Directions
                        </a>
                      </Button>
                    )}
                    {canCancel && (
                      <Button size="sm" variant="ghost" className="h-9 rounded-lg text-destructive hover:text-destructive" onClick={() => setCancelId(b.id)}>
                        <XCircle className="mr-1.5 h-4 w-4" />Cancel
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    );

  return (
    <MainLayout>
      <div className="container max-w-3xl py-6 px-5">
        <h1 className="text-2xl font-bold mb-1">My Bookings</h1>
        <p className="text-sm text-muted-foreground mb-5">Track your requests and past parking.</p>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <Tabs defaultValue="current">
            <TabsList className="grid w-full grid-cols-2 mb-4">
              <TabsTrigger value="current">Upcoming ({current.length})</TabsTrigger>
              <TabsTrigger value="past">Past ({past.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="current">{renderList(current, "No upcoming bookings.")}</TabsContent>
            <TabsContent value="past">{renderList(past, "No past bookings yet.")}</TabsContent>
          </Tabs>
        )}
      </div>

      <AlertDialog open={!!cancelId} onOpenChange={(open) => !open && setCancelId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
            <AlertDialogDescription>The slot will be released for other drivers.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>Keep booking</AlertDialogCancel>
            <AlertDialogAction onClick={cancelBooking} disabled={cancelling} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {cancelling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Cancel booking
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
};

export default MyBookings;
