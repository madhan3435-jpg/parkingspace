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
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { CalendarCheck, Car, Clock, Loader2, IndianRupee, CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface BookingFormProps {
  parkingSpaceId: string;
  hourlyRate: number;
  carRate?: number | null;
  carCapacity: number;
  availableSlots: number;
  userId: string;
  onBookingComplete?: () => void;
}

export const BookingForm = ({
  parkingSpaceId,
  hourlyRate,
  carRate,
  carCapacity,
  availableSlots,
  userId,
  onBookingComplete,
}: BookingFormProps) => {
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [hours, setHours] = useState(1);
  const [carCount, setCarCount] = useState(1);
  const [bookingDate, setBookingDate] = useState<Date | undefined>(undefined);
  const [bookingTime, setBookingTime] = useState("09:00");
  const [submitting, setSubmitting] = useState(false);

  // Use car rate if available, otherwise fall back to hourly rate
  const effectiveCarRate = carRate || hourlyRate;
  
  // Calculate total based on car rate
  const totalAmount = carCount * effectiveCarRate * hours;
  const platformFee = 0;
  const grandTotal = totalAmount + platformFee;

  // Check if it's a pre-booking (future date selected)
  const isPreBooking = bookingDate && bookingDate > new Date();

  const handleBookNow = async () => {
    if (!termsAccepted) {
      toast({
        title: "Terms Required",
        description: "Please accept the terms and conditions before booking.",
        variant: "destructive",
      });
      return;
    }

    if (carCount === 0) {
      toast({
        title: "Select Vehicles",
        description: "Please select at least one car to book.",
        variant: "destructive",
      });
      return;
    }

    if (hours < 1) {
      toast({
        title: "Invalid Duration",
        description: "Please select at least 1 hour.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);

    try {
      let startTime: Date;
      
      if (bookingDate) {
        // Pre-booking with selected date and time
        const [bookingHour, bookingMinute] = bookingTime.split(":").map(Number);
        startTime = new Date(bookingDate);
        startTime.setHours(bookingHour, bookingMinute, 0, 0);
      } else {
        // Instant booking
        startTime = new Date();
      }
      
      const endTime = new Date(startTime.getTime() + hours * 60 * 60 * 1000);

      const { data, error } = await supabase.from("bookings").insert({
        user_id: userId,
        parking_space_id: parkingSpaceId,
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        hours,
        amount: totalAmount,
        platform_fee: platformFee,
        total_amount: grandTotal,
        status: "pending",
      }).select().single();

      if (error) {
        console.error("Booking error:", error);
        toast({
          title: "Booking Failed",
          description: error.message || "Failed to create booking. Please try again.",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: isPreBooking ? "Pre-Booking Confirmed!" : "Booking Request Sent!",
        description: isPreBooking 
          ? `Your spot is reserved for ${format(startTime, "PPP")} at ${bookingTime}. Owner will confirm shortly.`
          : "The owner will confirm your booking shortly. Please verify details upon arrival.",
      });

      onBookingComplete?.();
    } catch (err) {
      console.error("Booking error:", err);
      toast({
        title: "Error",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Generate time slots from 6 AM to 11 PM
  const timeSlots = [];
  for (let h = 6; h <= 23; h++) {
    timeSlots.push(`${h.toString().padStart(2, "0")}:00`);
    timeSlots.push(`${h.toString().padStart(2, "0")}:30`);
  }

  return (
    <div className="p-4 border rounded-lg bg-primary/5 space-y-4">
      <h3 className="font-semibold flex items-center gap-2 text-base">
        <CalendarCheck className="h-5 w-5 text-primary" />
        Book This Parking Space
      </h3>

      {/* Booking Type Toggle */}
      <div className="flex gap-2">
        <Button
          type="button"
          variant={!bookingDate ? "default" : "outline"}
          size="sm"
          className="flex-1"
          onClick={() => setBookingDate(undefined)}
        >
          Book Now
        </Button>
        <Button
          type="button"
          variant={bookingDate ? "default" : "outline"}
          size="sm"
          className="flex-1"
          onClick={() => setBookingDate(new Date())}
        >
          <CalendarIcon className="h-4 w-4 mr-1.5" />
          Pre-Book
        </Button>
      </div>

      {/* Date Selection for Pre-Booking */}
      {bookingDate !== undefined && (
        <div className="space-y-3 p-3 bg-muted/50 rounded-lg">
          <Label className="text-sm font-medium">Select Date & Time</Label>
          
          <div className="grid grid-cols-2 gap-3">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "justify-start text-left font-normal h-10",
                    !bookingDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {bookingDate ? format(bookingDate, "PP") : "Pick date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={bookingDate}
                  onSelect={setBookingDate}
                  disabled={(date) => date < new Date()}
                  initialFocus
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>

            <Select value={bookingTime} onValueChange={setBookingTime}>
              <SelectTrigger className="h-10">
                <SelectValue placeholder="Time" />
              </SelectTrigger>
              <SelectContent>
                {timeSlots.map((time) => (
                  <SelectItem key={time} value={time}>
                    {time}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Car Selection - Simplified */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Number of Cars</Label>
        <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2">
            <Car className="h-5 w-5 text-primary" />
            <div>
              <span className="text-sm font-medium">Car</span>
              <span className="text-xs text-muted-foreground ml-2">₹{effectiveCarRate}/hr</span>
            </div>
          </div>
          <Select value={carCount.toString()} onValueChange={(v) => setCarCount(parseInt(v))}>
            <SelectTrigger className="w-20 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: Math.min(carCapacity, availableSlots, 5) }, (_, i) => i + 1).map((num) => (
                <SelectItem key={num} value={num.toString()}>
                  {num}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Duration Selection */}
      <div className="space-y-2">
        <Label className="text-sm font-medium flex items-center gap-1.5">
          <Clock className="h-4 w-4" />
          Duration
        </Label>
        <Select value={hours.toString()} onValueChange={(v) => setHours(parseInt(v))}>
          <SelectTrigger className="h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4, 5, 6, 8, 10, 12, 24].map((h) => (
              <SelectItem key={h} value={h.toString()}>
                {h} {h === 1 ? "hour" : "hours"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Price Summary */}
      <div className="p-3 bg-muted/50 rounded-lg space-y-2">
        <div className="flex justify-between items-center text-sm">
          <span className="text-muted-foreground">{carCount} Car × {hours}hr × ₹{effectiveCarRate}</span>
          <span className="font-medium">₹{totalAmount}</span>
        </div>
        <div className="flex justify-between items-center font-semibold text-base pt-2 border-t border-border/50">
          <span>Total</span>
          <span className="text-primary flex items-center">
            <IndianRupee className="h-4 w-4" />
            {grandTotal}
          </span>
        </div>
      </div>

      {/* Terms and Conditions */}
      <div className="p-3 bg-muted/50 rounded-lg">
        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox
            checked={termsAccepted}
            onCheckedChange={(checked) => setTermsAccepted(checked as boolean)}
            className="mt-0.5 h-4 w-4"
          />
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

      <Button
        onClick={handleBookNow}
        className="w-full h-11"
        disabled={!termsAccepted || carCount === 0 || submitting}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Booking...
          </>
        ) : (
          <>
            <CalendarCheck className="h-4 w-4 mr-2" />
            {isPreBooking ? "Pre-Book" : "Book Now"} • ₹{grandTotal}
          </>
        )}
      </Button>
    </div>
  );
};
