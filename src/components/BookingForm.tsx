import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { CalendarCheck, Car, Bike, Truck, Clock, Loader2, Minus, Plus, IndianRupee } from "lucide-react";

interface BookingFormProps {
  parkingSpaceId: string;
  hourlyRate: number;
  bikeRate?: number | null;
  carRate?: number | null;
  heavyVehicleRate?: number | null;
  minRate?: number | null;
  maxRate?: number | null;
  carCapacity: number;
  bikeCapacity: number;
  heavyVehicleCapacity?: number;
  availableSlots: number;
  userId: string;
  onBookingComplete?: () => void;
}

export const BookingForm = ({
  parkingSpaceId,
  hourlyRate,
  bikeRate,
  carRate,
  heavyVehicleRate,
  minRate,
  maxRate,
  carCapacity,
  bikeCapacity,
  heavyVehicleCapacity = 0,
  availableSlots,
  userId,
  onBookingComplete,
}: BookingFormProps) => {
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [hours, setHours] = useState(1);
  const [carCount, setCarCount] = useState(0);
  const [bikeCount, setBikeCount] = useState(0);
  const [heavyVehicleCount, setHeavyVehicleCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const totalVehicles = carCount + bikeCount + heavyVehicleCount;
  
  // Use specific rates if available, otherwise fall back to hourly rate
  const effectiveBikeRate = bikeRate || hourlyRate;
  const effectiveCarRate = carRate || hourlyRate;
  const effectiveHeavyRate = heavyVehicleRate || hourlyRate;
  
  // Calculate total based on individual vehicle rates
  const bikeTotal = bikeCount * effectiveBikeRate * hours;
  const carTotal = carCount * effectiveCarRate * hours;
  const heavyTotal = heavyVehicleCount * effectiveHeavyRate * hours;
  const totalAmount = bikeTotal + carTotal + heavyTotal;
  const platformFee = 0; // No platform fee
  const grandTotal = totalAmount + platformFee;

  const handleCarCountChange = (delta: number) => {
    const newCount = Math.max(0, Math.min(carCount + delta, carCapacity, availableSlots - bikeCount - heavyVehicleCount));
    setCarCount(newCount);
  };

  const handleBikeCountChange = (delta: number) => {
    const newCount = Math.max(0, Math.min(bikeCount + delta, bikeCapacity, availableSlots - carCount - heavyVehicleCount));
    setBikeCount(newCount);
  };

  const handleHeavyVehicleCountChange = (delta: number) => {
    const newCount = Math.max(0, Math.min(heavyVehicleCount + delta, heavyVehicleCapacity, availableSlots - carCount - bikeCount));
    setHeavyVehicleCount(newCount);
  };

  const handleBookNow = async () => {
    if (!termsAccepted) {
      toast({
        title: "Terms Required",
        description: "Please accept the terms and conditions before booking.",
        variant: "destructive",
      });
      return;
    }

    if (totalVehicles === 0) {
      toast({
        title: "Select Vehicles",
        description: "Please select at least one vehicle to book.",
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
      const startTime = new Date();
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
        title: "Booking Request Sent!",
        description: "The owner will confirm your booking shortly. Please verify details upon arrival.",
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

  return (
    <div className="p-3 sm:p-4 border rounded-lg bg-primary/5 space-y-3 sm:space-y-4">
      <h3 className="font-semibold flex items-center gap-2 text-sm sm:text-base">
        <CalendarCheck className="h-5 w-5 text-primary" />
        Book This Parking Space
      </h3>

      {/* Vehicle Selection */}
      <div className="space-y-2 sm:space-y-3">
        <Label className="text-xs sm:text-sm font-medium">Select Vehicles</Label>
        
        {bikeCapacity > 0 && (
          <div className="flex items-center justify-between p-2 sm:p-3 bg-muted/50 rounded-lg gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <Bike className="h-4 w-4 sm:h-5 sm:w-5 text-primary shrink-0" />
              <div className="min-w-0">
                <span className="text-sm sm:text-base">Bike</span>
                <span className="text-[10px] sm:text-xs text-muted-foreground ml-1">₹{effectiveBikeRate}/hr</span>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 sm:h-8 sm:w-8"
                onClick={() => handleBikeCountChange(-1)}
                disabled={bikeCount === 0}
              >
                <Minus className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
              <span className="w-6 sm:w-8 text-center font-semibold text-sm sm:text-base">{bikeCount}</span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 sm:h-8 sm:w-8"
                onClick={() => handleBikeCountChange(1)}
                disabled={bikeCount >= bikeCapacity || totalVehicles >= availableSlots}
              >
                <Plus className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
            </div>
          </div>
        )}

        {carCapacity > 0 && (
          <div className="flex items-center justify-between p-2 sm:p-3 bg-muted/50 rounded-lg gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <Car className="h-4 w-4 sm:h-5 sm:w-5 text-primary shrink-0" />
              <div className="min-w-0">
                <span className="text-sm sm:text-base">Car</span>
                <span className="text-[10px] sm:text-xs text-muted-foreground ml-1">₹{effectiveCarRate}/hr</span>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 sm:h-8 sm:w-8"
                onClick={() => handleCarCountChange(-1)}
                disabled={carCount === 0}
              >
                <Minus className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
              <span className="w-6 sm:w-8 text-center font-semibold text-sm sm:text-base">{carCount}</span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 sm:h-8 sm:w-8"
                onClick={() => handleCarCountChange(1)}
                disabled={carCount >= carCapacity || totalVehicles >= availableSlots}
              >
                <Plus className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
            </div>
          </div>
        )}

        {heavyVehicleCapacity > 0 && (
          <div className="flex items-center justify-between p-2 sm:p-3 bg-muted/50 rounded-lg gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <Truck className="h-4 w-4 sm:h-5 sm:w-5 text-primary shrink-0" />
              <div className="min-w-0">
                <span className="text-sm sm:text-base">Heavy</span>
                <span className="text-[10px] sm:text-xs text-muted-foreground ml-1">₹{effectiveHeavyRate}/hr</span>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 sm:h-8 sm:w-8"
                onClick={() => handleHeavyVehicleCountChange(-1)}
                disabled={heavyVehicleCount === 0}
              >
                <Minus className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
              <span className="w-6 sm:w-8 text-center font-semibold text-sm sm:text-base">{heavyVehicleCount}</span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 sm:h-8 sm:w-8"
                onClick={() => handleHeavyVehicleCountChange(1)}
                disabled={heavyVehicleCount >= heavyVehicleCapacity || totalVehicles >= availableSlots}
              >
                <Plus className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Duration Selection */}
      <div className="space-y-2">
        <Label className="text-xs sm:text-sm font-medium flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          Duration
        </Label>
        <Select value={hours.toString()} onValueChange={(v) => setHours(parseInt(v))}>
          <SelectTrigger className="h-9 sm:h-10 text-sm">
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

      {/* Price Breakdown */}
      {totalVehicles > 0 && (
        <div className="p-2.5 sm:p-3 bg-muted/50 rounded-lg space-y-1.5 sm:space-y-2">
          {bikeCount > 0 && (
            <div className="flex justify-between items-center text-xs sm:text-sm">
              <span className="text-muted-foreground">{bikeCount} Bike × {hours}hr</span>
              <span className="font-medium">₹{bikeTotal}</span>
            </div>
          )}
          {carCount > 0 && (
            <div className="flex justify-between items-center text-xs sm:text-sm">
              <span className="text-muted-foreground">{carCount} Car × {hours}hr</span>
              <span className="font-medium">₹{carTotal}</span>
            </div>
          )}
          {heavyVehicleCount > 0 && (
            <div className="flex justify-between items-center text-xs sm:text-sm">
              <span className="text-muted-foreground">{heavyVehicleCount} Heavy × {hours}hr</span>
              <span className="font-medium">₹{heavyTotal}</span>
            </div>
          )}
          <div className="flex justify-between items-center font-semibold text-sm sm:text-base pt-1.5 sm:pt-2 border-t border-border/50 mt-1.5">
            <span>Total</span>
            <span className="text-primary flex items-center">
              <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              {grandTotal}
            </span>
          </div>
        </div>
      )}

      {/* Terms and Conditions */}
      <div className="p-2.5 sm:p-3 bg-muted/50 rounded-lg">
        <label className="flex items-start gap-2 sm:gap-3 cursor-pointer">
          <Checkbox
            checked={termsAccepted}
            onCheckedChange={(checked) => setTermsAccepted(checked as boolean)}
            className="mt-0.5 h-4 w-4"
          />
          <div className="text-xs sm:text-sm">
            <span className="font-medium">I agree to Terms</span>
            <ul className="mt-1 sm:mt-2 space-y-0.5 text-muted-foreground text-[10px] sm:text-xs">
              <li>• Verify details on arrival</li>
              <li>• Check spot condition before parking</li>
              <li>• I'm responsible for my vehicle</li>
            </ul>
          </div>
        </label>
      </div>

      <Button
        onClick={handleBookNow}
        className="w-full h-10 sm:h-11 text-sm sm:text-base"
        disabled={!termsAccepted || totalVehicles === 0 || submitting}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            Booking...
          </>
        ) : (
          <>
            <CalendarCheck className="h-4 w-4 mr-1.5" />
            Book Now {totalVehicles > 0 && <span className="ml-1">• ₹{grandTotal}</span>}
          </>
        )}
      </Button>
    </div>
  );
};