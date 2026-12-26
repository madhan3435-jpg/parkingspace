import { useState } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { CalendarCheck, Car, Bike, Truck, Clock, Loader2, IndianRupee, CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppSettings } from "@/hooks/useAppSettings";
import { PaymentMethods } from "@/components/booking/PaymentMethods";
import { VehicleDetails, emptyVehicleDetails, checkVehicleDetails, vehicleRpcArgs, VehicleDetailsValue } from "@/components/booking/VehicleDetails";
import { rpc } from "@/lib/rpc";
import { ShieldCheck } from "lucide-react";

interface BookingFormProps {
  parkingSpaceId: string;
  hourlyRate: number;
  carRate?: number | null;
  bikeRate?: number | null;
  carCapacity: number;
  bikeCapacity?: number | null;
  availableSlots: number;
  carAvailable?: number | null;
  bikeAvailable?: number | null;
  heavyVehicleRate?: number | null;
  heavyVehicleCapacity?: number | null;
  heavyVehicleAvailable?: number | null;
  userId: string;
  onBookingComplete?: () => void;
}

export const BookingForm = ({
  parkingSpaceId,
  hourlyRate,
  carRate,
  bikeRate,
  carCapacity,
  bikeCapacity,
  availableSlots,
  carAvailable,
  bikeAvailable,
  heavyVehicleRate,
  heavyVehicleCapacity,
  heavyVehicleAvailable,
  userId,
  onBookingComplete,
}: BookingFormProps) => {
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [hours, setHours] = useState(1);
  const [vehicleType, setVehicleType] = useState(() => carCapacity > 0 ? "car" : (bikeCapacity ?? 0) > 0 ? "bike" : (heavyVehicleCapacity ?? 0) > 0 ? "lorry" : "car");
  const vehicleCount = 1; // one vehicle per booking
  const [vehicle, setVehicle] = useState<VehicleDetailsValue>(emptyVehicleDetails);
  const [bookingDate, setBookingDate] = useState<Date | undefined>(undefined);
  const [bookingTime, setBookingTime] = useState("09:00");
  const [submitting, setSubmitting] = useState(false);
  const { settings } = useAppSettings();

  const effectiveCarRate = carRate || hourlyRate;
  const effectiveBikeRate = bikeRate || Math.round(hourlyRate * 0.4);
  const effectiveLorryRate = heavyVehicleRate || hourlyRate;

  const getRate = () => {
    switch (vehicleType) {
      case "bike": return effectiveBikeRate;
      case "lorry": return effectiveLorryRate;
      default: return effectiveCarRate;
    }
  };

  const getCapacity = () => {
    switch (vehicleType) {
      case "bike": return bikeCapacity ?? availableSlots;
      case "lorry": return heavyVehicleCapacity || 0;
      default: return carCapacity;
    }
  };

  const getVehicleLabel = () => {
    switch (vehicleType) {
      case "bike": return "Bike";
      case "lorry": return "Lorry";
      default: return "Car";
    }
  };

  const rate = getRate();
  const totalAmount = vehicleCount * rate * hours;
  // Must match create_booking() in the database
  const platformFee = Math.round(totalAmount * settings.commissionPercent) / 100;
  const grandTotal = totalAmount + platformFee;
  // The chosen start (date + time), or null for "Book Now"
  const chosenStart = (() => {
    if (!bookingDate) return null;
    const [bh, bm] = bookingTime.split(":").map(Number);
    const d = new Date(bookingDate);
    d.setHours(bh, bm, 0, 0);
    return d;
  })();
  const isPreBooking = !!chosenStart && chosenStart.getTime() > Date.now();

  /** Pre-Book opens on the next half hour today, or tomorrow morning when it is late */
  const startPreBook = () => {
    const now = new Date();
    const next = new Date(now.getTime() + 30 * 60 * 1000);
    next.setMinutes(next.getMinutes() < 30 ? 30 : 60, 0, 0);
    const sameDay = next.toDateString() === now.toDateString();
    if (sameDay && next.getHours() >= 6) {
      setBookingDate(now);
      setBookingTime(`${String(next.getHours()).padStart(2, "0")}:${next.getMinutes() === 0 ? "00" : "30"}`);
    } else {
      const day = new Date(now);
      if (!sameDay || now.getHours() >= 6) day.setDate(day.getDate() + 1);
      setBookingDate(day);
      setBookingTime("09:00");
    }
  };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const handleBookNow = async () => {
    if (!termsAccepted) {
      toast({ title: "Terms Required", description: "Please accept the terms and conditions.", variant: "destructive" });
      return;
    }
    const problem = checkVehicleDetails(vehicle);
    if (problem) {
      toast({ title: "Check the vehicle details", description: problem, variant: "destructive" });
      return;
    }
    if (freeOfType < 1) {
      toast({ title: `No free ${getVehicleLabel().toLowerCase()} slot`, description: "Try the other vehicle type or another space.", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      let startTime: Date;
      if (bookingDate) {
        const [bh, bm] = bookingTime.split(":").map(Number);
        startTime = new Date(bookingDate);
        startTime.setHours(bh, bm, 0, 0);
      } else {
        startTime = new Date();
      }

      if (startTime.getTime() < Date.now() - 5 * 60 * 1000) {
        toast({ title: "Pick a later time", description: "That start time has already passed today.", variant: "destructive" });
        return;
      }

      const { error } = await rpc("book_parking", {
        _parking_space_id: parkingSpaceId,
        _hours: hours,
        _vehicle_type: vehicleType,
        ...vehicleRpcArgs(vehicle),
        _start_time: startTime.toISOString(),
      });

      if (error) {
        toast({ title: "Booking Failed", description: error.message || "Failed to create booking.", variant: "destructive" });
        return;
      }

      toast({
        title: isPreBooking ? "Pre-Booking Request Sent!" : "Booking Request Sent!",
        description: isPreBooking
          ? `Requested for ${format(startTime, "PPP")} at ${bookingTime}. The Space Provider will confirm it soon. Track it in My Bookings.`
          : "The Space Provider will confirm your booking shortly. Track it in My Bookings.",
      });
      onBookingComplete?.();
    } catch (err) {
      console.error("Booking error:", err);
      toast({ title: "Error", description: "Something went wrong.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const timeSlots = [];
  for (let h = 6; h <= 23; h++) {
    timeSlots.push(`${h.toString().padStart(2, "0")}:00`);
    timeSlots.push(`${h.toString().padStart(2, "0")}:30`);
  }

  const freeOfType = vehicleType === "bike" ? (bikeAvailable ?? availableSlots) : vehicleType === "lorry" ? (heavyVehicleAvailable ?? 0) : (carAvailable ?? availableSlots);

  return (
    <div className="p-4 border rounded-lg bg-primary/5 space-y-4">
      <h3 className="font-semibold flex items-center gap-2 text-base">
        <CalendarCheck className="h-5 w-5 text-primary" />
        Book This Parking Space
      </h3>

      {/* Booking Type Toggle */}
      <div className="flex gap-2">
        <Button type="button" variant={!bookingDate ? "default" : "outline"} size="sm" className="flex-1" onClick={() => setBookingDate(undefined)}>
          Book Now
        </Button>
        <Button type="button" variant={bookingDate ? "default" : "outline"} size="sm" className="flex-1" onClick={startPreBook}>
          <CalendarIcon className="h-4 w-4 mr-1.5" />Pre-Book
        </Button>
      </div>

      {/* Date Selection for Pre-Booking */}
      {bookingDate !== undefined && (
        <div className="space-y-3 p-3 bg-muted/50 rounded-lg">
          <Label className="text-sm font-medium">Select Date & Time</Label>
          <div className="grid grid-cols-2 gap-3">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("justify-start text-left font-normal h-10", !bookingDate && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {bookingDate ? format(bookingDate, "PP") : "Pick date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={bookingDate} onSelect={setBookingDate} disabled={(date) => date < startOfToday} initialFocus className="pointer-events-auto" />
              </PopoverContent>
            </Popover>
            <Select value={bookingTime} onValueChange={setBookingTime}>
              <SelectTrigger className="h-10"><SelectValue placeholder="Time" /></SelectTrigger>
              <SelectContent>
                {timeSlots.map((time) => (
                  <SelectItem key={time} value={time}>{time}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Vehicle Type Tabs */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Vehicle Type</Label>
        <Tabs value={vehicleType} onValueChange={(v) => setVehicleType(v)}>
          <TabsList className="w-full">
            {carCapacity > 0 && <TabsTrigger value="car" className="flex-1 gap-1.5">
              <Car className="h-4 w-4" /> Car
            </TabsTrigger>}
            {(bikeCapacity ?? 0) > 0 && <TabsTrigger value="bike" className="flex-1 gap-1.5">
              <Bike className="h-4 w-4" /> Bike
            </TabsTrigger>}
            {(heavyVehicleCapacity ?? 0) > 0 && <TabsTrigger value="lorry" className="flex-1 gap-1.5">
              <Truck className="h-4 w-4" /> Lorry
            </TabsTrigger>}
          </TabsList>
        </Tabs>

        <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2">
            {vehicleType === "bike" ? <Bike className="h-5 w-5 text-primary" /> : vehicleType === "lorry" ? <Truck className="h-5 w-5 text-primary" /> : <Car className="h-5 w-5 text-primary" />}
            <span className="text-sm font-medium">{getVehicleLabel()}</span>
            <span className="text-xs text-muted-foreground">₹{rate}/hr</span>
          </div>
          <span className={`text-xs font-semibold ${freeOfType > 0 ? "text-emerald-600" : "text-destructive"}`}>
            {freeOfType > 0 ? `${freeOfType} free` : "Full"}
          </span>
        </div>
      </div>

      <VehicleDetails value={vehicle} onChange={setVehicle} idPrefix="hourly" />

      {/* Duration */}
      <div className="space-y-2">
        <Label className="text-sm font-medium flex items-center gap-1.5">
          <Clock className="h-4 w-4" /> Duration
        </Label>
        <Select value={hours.toString()} onValueChange={(v) => setHours(parseInt(v))}>
          <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4, 5, 6, 8, 10, 12, 24].map((h) => (
              <SelectItem key={h} value={h.toString()}>{h} {h === 1 ? "hour" : "hours"}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Price Summary */}
      <div className="p-3 bg-muted/50 rounded-lg space-y-2">
        <div className="flex justify-between items-center text-sm">
          <span className="text-muted-foreground">{getVehicleLabel()} × {hours}hr × ₹{rate}</span>
          <span className="font-medium">₹{totalAmount}</span>
        </div>
        {platformFee > 0 && (
          <div className="flex justify-between items-center text-sm">
            <span className="text-muted-foreground">Platform fee ({settings.commissionPercent}%)</span>
            <span className="font-medium">₹{platformFee}</span>
          </div>
        )}
        <div className="flex justify-between items-center font-semibold text-base pt-2 border-t border-border/50">
          <span>{grandTotal === 0 ? "Free parking" : "Estimated total"}</span>
          <span className="text-primary flex items-center">{grandTotal === 0 ? "₹0" : <><IndianRupee className="h-4 w-4" />{grandTotal}</>}</span>
        </div>
        {grandTotal > 0 && (
          <p className="text-xs text-muted-foreground">
            You pay only for the time you actually park, in 30-minute steps (minimum 30 minutes), from when the Space Provider enters your code until you leave. Pay the Space Provider by cash or UPI.
          </p>
        )}
      </div>

      <PaymentMethods free={grandTotal === 0} />

      {/* Verification notice shown before every booking request */}
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-1.5">
        <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" />Verification notice</p>
        <p className="text-xs text-muted-foreground">Both the Space Seeker and Space Provider are responsible for checking the vehicle and parking details before parking.</p>
      </div>

      {/* Terms */}
      <div className="p-3 bg-muted/50 rounded-lg">
        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox checked={termsAccepted} onCheckedChange={(checked) => setTermsAccepted(checked as boolean)} className="mt-0.5 h-4 w-4" />
          <div className="text-sm">
            <span className="font-medium">I agree to Terms</span>
            <ul className="mt-2 space-y-0.5 text-muted-foreground text-xs">
              <li>• Verify details on arrival</li>
              <li>• Check spot condition before parking</li>
              <li>• I'm responsible for my vehicle</li>
            </ul>
          </div>
        </label>
      </div>

      <Button onClick={handleBookNow} className="w-full h-11" disabled={!termsAccepted || freeOfType < 1 || submitting}>
        {submitting ? (
          <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Booking...</>
        ) : (
          <><CalendarCheck className="h-4 w-4 mr-2" />{isPreBooking ? "Pre-Book" : "Book"}</>
        )}
      </Button>
    </div>
  );
};