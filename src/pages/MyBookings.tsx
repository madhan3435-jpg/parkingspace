import { useEffect, useState, useCallback, useRef } from "react";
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
import { Calendar, Clock, MapPin, Loader2, Search, IndianRupee, Car } from "lucide-react";
import { DriverBookingStep, DriverBooking } from "@/components/booking/DriverBookingStep";
import { useVerifiedIds } from "@/lib/verified";
import { billedLabel, needsAction } from "@/lib/booking";
import { RateBooking } from "@/components/rating/RateBooking";
import { ViewPassButton } from "@/components/booking/BookingPass";
import { ExtensionMap, extensionUnpaid, fetchExtensions } from "@/lib/extensions";
import { SpacePartner, fetchSpacePartners } from "@/lib/spacePartner";
import { SpacePartnerLine } from "@/components/booking/SpacePartnerLine";

type Status = "pending" | "confirmed" | "active" | "completed" | "cancelled";

interface Booking extends DriverBooking {
  amount: number;
  platform_fee: number | null;
  status: Status;
  parking_space_id: string;
}

const STATUS_STYLE: Record<Status, { label: string; className: string }> = {
  pending: { label: "Waiting for space partner", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  confirmed: { label: "Confirmed", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  active: { label: "Active", className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30" },
  completed: { label: "Completed", className: "bg-muted text-muted-foreground border-border" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive border-destructive/30" },
};


const MyBookings = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const verifiedOwners = useVerifiedIds(bookings.map((b) => b.parking_spaces?.owner_id));
  // Space partner name + number for every booking's space (before and after accepting)
  const [partners, setPartners] = useState<Record<string, SpacePartner>>({});
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [rated, setRated] = useState<Record<string, number>>({});
  const [extensions, setExtensions] = useState<ExtensionMap>({});
  // A pass with an extension still to pay stays under "Now"
  const isCurrent = (b: Booking) => needsAction(b) || extensionUnpaid(extensions[b.id]);
  const firstLoad = useRef(true);
  const [loading, setLoading] = useState(true);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const isFirstLoad = firstLoad.current;
    // Only the first visit needs the cleanup RPC. Polling every 10 seconds
    // must not repeatedly run a database-wide maintenance function.
    if (isFirstLoad) {
      setLoading(true);
      await tidyExpiredBookings();
    }

    const { data, error } = await supabase
      .from("bookings")
      .select("id, start_time, end_time, hours, amount, platform_fee, total_amount, status, vehicle_count, parking_space_id, checked_in_at, checked_out_at, paid_at, hourly_total, fee_percent, is_free, billed_minutes, booking_type, vehicle_type, vehicle_number, car_size, for_self, driver_name, listed_amount, parking_spaces (id, owner_id, name, address, latitude, longitude)")
      .eq("user_id", user.id)
      .order("start_time", { ascending: false })
      .limit(100);

    if (error) {
      if (isFirstLoad) toast({ title: "Couldn't load bookings", description: error.message, variant: "destructive" });
      setLoading(false);
      firstLoad.current = false;
      return;
    }

    const list = (data ?? []) as unknown as Booking[];
    // Extensions affect the Now/Past grouping, so fetch them with the main
    // booking query. Contact details, ratings and pass codes are secondary
    // and should never hold the page itself behind a loading screen.
    const extensionData = await fetchExtensions();
    setBookings(list);
    setExtensions(extensionData);
    setLoading(false);
    firstLoad.current = false;

    // Enrich the already-visible bookings in parallel, without blocking render.
    const spaceIds = [...new Set(list.map((b) => b.parking_space_id))];
    const tasks: Promise<void>[] = [
      fetchSpacePartners(spaceIds).then(setPartners),
    ];

    if (list.some((b) => b.status === "completed")) {
      tasks.push(
        rpc("get_my_given_ratings").then(({ data: r }: { data: unknown }) => {
          setRated(Object.fromEntries(((r ?? []) as { booking_id: string; stars: number }[]).map((x) => [x.booking_id, x.stars])));
        })
      );
    } else {
      setRated({});
    }

    if (list.some((b) => b.status === "confirmed" || b.status === "active")) {
      tasks.push(
        rpc("get_my_booking_codes").then(({ data: codeRows }: { data: unknown }) => {
          setCodes(Object.fromEntries(((codeRows ?? []) as { booking_id: string; code: string }[]).map((r) => [r.booking_id, r.code])));
        })
      );
    } else {
      setCodes({});
    }

    void Promise.all(tasks).catch((cause) => console.warn("Booking details could not be refreshed:", cause));
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  // While a booking is in progress, check every 10 seconds so the screen moves
  // on by itself when the owner accepts or enters the code.
  const hasLive = bookings.some((b) => ["pending", "confirmed", "active"].includes(b.status) || (b.status === "completed" && !b.paid_at));
  useEffect(() => {
    if (!hasLive) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 10000);
    return () => window.clearInterval(id);
  }, [hasLive, load]);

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

  const renderCurrent = (list: Booking[]) =>
    list.length === 0 ? (
      <div className="text-center py-14">
        <Calendar className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground mb-4">No bookings right now.</p>
        <Button asChild size="sm" className="h-10 rounded-xl">
          <Link to="/search"><Search className="mr-2 h-4 w-4" />Find Parking</Link>
        </Button>
      </div>
    ) : (
      <div className="space-y-4">
        {list.map((b) => (
          <DriverBookingStep
            key={b.id}
            booking={b}
            code={codes[b.id] ?? null}
            ownerPhone={partners[b.parking_space_id]?.phone ?? null}
            ownerName={partners[b.parking_space_id]?.name ?? null}
            onCancel={setCancelId}
            ratedStars={rated[b.id] ?? null}
            extension={extensions[b.id] ?? null}
            onChanged={load}
            ownerVerified={!!b.parking_spaces?.owner_id && verifiedOwners.has(b.parking_spaces.owner_id)}
          />
        ))}
      </div>
    );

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
                    {b.booking_type === "monthly"
                      ? `${format(new Date(b.start_time), "d MMM")} – ${format(new Date(b.end_time), "d MMM yyyy")}`
                      : format(new Date(b.start_time), "d MMM yyyy")}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    {b.booking_type === "monthly"
                      ? "30-day pass"
                      : b.checked_in_at && b.checked_out_at
                        ? `${format(new Date(b.checked_in_at), "h:mm a")} – ${format(new Date(b.checked_out_at), "h:mm a")}`
                        : `${format(new Date(b.start_time), "h:mm a")} – ${format(new Date(b.end_time), "h:mm a")}`}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Car className="h-4 w-4 text-muted-foreground" />
                    {b.vehicle_count ?? 1} vehicle{(b.vehicle_count ?? 1) > 1 ? "s" : ""} · {b.booking_type === "monthly" ? "Monthly pass" : b.status === "completed" && b.checked_out_at ? billedLabel(b) : `${b.hours}h`}
                  </div>
                  <div className="flex items-center gap-0.5 font-semibold">
                    {b.is_free ? "Free" : <><IndianRupee className="h-4 w-4" />{Number(b.total_amount)}</>}
                  </div>
                </div>

                <SpacePartnerLine
                  name={partners[b.parking_space_id]?.name}
                  phone={partners[b.parking_space_id]?.phone}
                  verified={partners[b.parking_space_id]?.verified}
                  compact
                />

                {b.status !== "cancelled" && (
                  <ViewPassButton bookingId={b.id} className="h-10 w-full" />
                )}

                {(b.status === "completed" && (b.paid_at || b.is_free)
                  || (b.booking_type === "monthly" && b.status === "active" && !!b.paid_at)) && (
                  <div className="border-t pt-3">
                    <RateBooking bookingId={b.id} title="Rate this space" given={rated[b.id] ?? null} />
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
        <p className="text-sm text-muted-foreground mb-5">Your code and next step appear here.</p>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <Tabs defaultValue="current">
            <TabsList className="grid w-full grid-cols-2 mb-4">
              <TabsTrigger value="current">Now ({current.length})</TabsTrigger>
              <TabsTrigger value="past">Past ({past.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="current">{renderCurrent(current)}</TabsContent>
            <TabsContent value="past">{renderList(past, "No past bookings yet.")}</TabsContent>
          </Tabs>
        )}
      </div>

      <AlertDialog open={!!cancelId} onOpenChange={(open) => !open && setCancelId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
            <AlertDialogDescription>The slot will be released for others.</AlertDialogDescription>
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
