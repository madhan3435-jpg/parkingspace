import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MapPin, ArrowLeft, Car, Bike, Truck, Sparkles } from "lucide-react";
import { LocationPickerMap } from "@/components/LocationPickerMap";
import { parkingSpaceSchema, normalizeIndianPhone } from "@/lib/validation";
import { useAppSettings } from "@/hooks/useAppSettings";
import { ImageUploader } from "@/components/ImageUploader";
import { AI_ENABLED } from "@/lib/features";
import { NOTE_MAX } from "@/lib/spaceDetails";
import { CityCombobox } from "@/components/CityCombobox";
import {
  SpaceDetailFields, PhoneVisibilityChoice, checkSpaceDetails, spaceDetailColumns, emptySpaceDetailDraft,
  type SpaceDetailDraft,
} from "@/components/owner/SpaceDetailFields";

interface City {
  id: string;
  name: string;
  state: string;
}

const AddParkingSpace = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [cities, setCities] = useState<City[]>([]);
  const [selectedState, setSelectedState] = useState("");
  const states = Array.from(new Set(cities.map((city) => city.state).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const citiesInSelectedState = selectedState ? cities.filter((city) => city.state === selectedState) : [];
  const [images, setImages] = useState<string[]>([]);
  const { settings } = useAppSettings();
  // Kind of space, covered or not, biggest car that fits, who sees the number
  const [details, setDetails] = useState<SpaceDetailDraft>(emptySpaceDetailDraft);
  // Hourly booking off: a listing has one price, for 30 days
  const monthlyOnly = !settings.hourlyEnabled;
  const req = settings.requiredFields;
  
  // Numbers carried over from the "See what you could earn" calculator on the home screen
  const [params] = useSearchParams();
  const fromCalc = (() => {
    const price = Number(params.get("price")), spaces = Number(params.get("spaces"));
    const vehicle = params.get("vehicle");
    return {
      price: price >= 1 && price <= 100000 ? String(Math.round(price)) : "",
      spaces: spaces >= 1 && spaces <= 50 ? String(Math.round(spaces)) : "1",
      vehicle: (vehicle === "car" || vehicle === "bike" || vehicle === "lorry" ? vehicle : "both") as "car" | "bike" | "lorry" | "both",
    };
  })();

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    address: "",
    city_id: "",
    latitude: 0,
    longitude: 0,
    hourly_rate: "",
    bike_rate: "",
    car_rate: "",
    heavy_vehicle_rate: "",
    min_hourly_rate: "",
    max_hourly_rate: "",
    total_slots: fromCalc.spaces,
    car_capacity: "",
    bike_capacity: "",
    vehicle_type: fromCalc.vehicle,
    parking_type: "paid" as "paid" | "free",
    monthly_enabled: false,
    monthly_price: fromCalc.price,
    monthly_car_price: fromCalc.vehicle !== "bike" ? fromCalc.price : "",
    monthly_bike_price: fromCalc.vehicle !== "car" ? fromCalc.price : "",
    has_cctv: false,
    has_ev_charging: false,
    is_available: true,
    owner_phone: "",
    has_custom_hours: false,
    operating_hours_start: "08:00",
    operating_hours_end: "22:00",
  });

  useEffect(() => {
    fetchCities();
  }, []);

  // If the admin requires opening hours, the hours fields are always shown
  useEffect(() => {
    if (req.listing_hours) setFormData((prev) => ({ ...prev, has_custom_hours: true }));
  }, [req.listing_hours]);

  // Pre-fill the contact phone from the owner's profile
  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("phone")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.phone) {
          setFormData((prev) => (prev.owner_phone ? prev : { ...prev, owner_phone: data.phone as string }));
        }
      });
  }, [user]);

  const fetchCities = async () => {
    const { data } = await supabase
      .from("cities")
      .select("*")
      .eq("is_active", true)
      .order("name");
    
    if (data) setCities(data);
  };

  const handleLocationSelect = (lat: number, lng: number, address: string) => {
    setFormData((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
      address: prev.address.trim() ? prev.address : address,
    }));
  };

  const generateDescription = async () => {
    if (generating) return;
    if (!formData.name.trim() && !formData.address.trim()) {
      toast({
        title: "Add a few details first",
        description: "Fill in the title or address above, then tap Write with AI.",
      });
      return;
    }
    setGenerating(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("listing-description", {
        body: {
          name: formData.name,
          address: formData.address,
          city: cities.find((c) => c.id === formData.city_id)?.name,
          parkingType: formData.parking_type,
          vehicleType: formData.vehicle_type === "both" ? "cars and bikes" : `${formData.vehicle_type}s`,
          covered: details.covered === true,
          cctv: formData.has_cctv,
          ev: formData.has_ev_charging,
          slots: parseInt(formData.total_slots) || null,
          hoursStart: formData.has_custom_hours ? formData.operating_hours_start : "00:00",
          hoursEnd: formData.has_custom_hours ? formData.operating_hours_end : "23:59",
          hourly: parseFloat(formData.hourly_rate) || null,
          car: parseFloat(formData.car_rate) || null,
          bike: parseFloat(formData.bike_rate) || null,
        },
      });
      if (fnError) {
        let msg = "The writing assistant is unavailable right now. Please try again.";
        try {
          const body = await (fnError as { context?: Response }).context?.json();
          if (body?.error) msg = body.error;
        } catch { /* keep default */ }
        toast({ title: "Couldn't write the description", description: msg, variant: "destructive" });
      } else if (data?.error) {
        toast({ title: "Couldn't write the description", description: data.error, variant: "destructive" });
      } else if (data?.description) {
        setFormData((prev) => ({ ...prev, description: data.description }));
        toast({
          title: "Description ready",
          description: "Review it and edit anything you'd like to change.",
        });
      }
    } catch {
      toast({
        title: "Couldn't write the description",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    }
    setGenerating(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.latitude || !formData.longitude) {
      toast({
        title: "Location Required",
        description: "Please select a location on the map.",
        variant: "destructive",
      });
      return;
    }

    const ownerPhone = normalizeIndianPhone(formData.owner_phone);

    const acceptsCars = formData.vehicle_type !== "bike" && formData.vehicle_type !== "lorry" &&
      (formData.vehicle_type !== "both" || formData.car_capacity.trim() === "" || Number(formData.car_capacity) > 0);
    const acceptsBikes = formData.vehicle_type !== "car" && formData.vehicle_type !== "lorry" &&
      (formData.vehicle_type !== "both" || formData.bike_capacity.trim() === "" || Number(formData.bike_capacity) > 0);

    // Fields the admin has made mandatory (Admin → Settings)
    const missing =
      (req.listing_address && formData.address.trim().length < 15 && "Please enter the full address, including building, street, area and PIN code") ||
      (req.listing_phone && !ownerPhone && "Phone number is required") ||
      (req.listing_title && !formData.name.trim() && "Please add a title for your parking space") ||
      (req.listing_description && formData.description.trim().length < 20 && "Please add a description (at least 20 characters)") ||
      checkSpaceDetails(details, formData.vehicle_type !== "bike" && formData.vehicle_type !== "lorry") ||
      (req.listing_hours && !formData.has_custom_hours && "Please set opening hours") ||
      (details.kind === "residential" && formData.monthly_enabled && acceptsCars && !(parseFloat(formData.monthly_car_price) > 0) && "Please set the car price for 30 days") ||
      (details.kind === "residential" && formData.monthly_enabled && acceptsBikes && !(parseFloat(formData.monthly_bike_price) > 0) && "Please set the bike price for 30 days") ||
      (!monthlyOnly && formData.parking_type === "paid" && !(parseFloat(formData.car_rate) > 0) && !(parseFloat(formData.bike_rate) > 0) && !(parseFloat(formData.heavy_vehicle_rate) > 0) &&
        "Please set a price per hour, or choose Free") ||
      (!monthlyOnly && details.kind === "residential" && formData.parking_type === "paid" && formData.monthly_enabled &&
        ((acceptsCars && !(parseFloat(formData.monthly_car_price) > 0)) ||
         (acceptsBikes && !(parseFloat(formData.monthly_bike_price) > 0))) &&
        "Please set a separate monthly price for each vehicle, or switch the monthly pass off");
    if (missing) {
      toast({ title: "Missing details", description: missing, variant: "destructive" });
      return;
    }

    // Validate form data using zod schema
    const validationData = {
      name: formData.name || undefined,
      description: formData.description || undefined,
      address: formData.address,
      city_id: formData.city_id,
      latitude: formData.latitude,
      longitude: formData.longitude,
      hourly_rate: parseFloat(formData.hourly_rate) || 0,
      min_hourly_rate: formData.min_hourly_rate ? parseFloat(formData.min_hourly_rate) : null,
      max_hourly_rate: formData.max_hourly_rate ? parseFloat(formData.max_hourly_rate) : null,
      total_slots: parseInt(formData.total_slots) || 1,
      car_capacity: formData.car_capacity ? parseInt(formData.car_capacity) : undefined,
      bike_capacity: formData.bike_capacity ? parseInt(formData.bike_capacity) : undefined,
      parking_type: formData.parking_type,
      owner_phone: ownerPhone || undefined,
      operating_hours_start: formData.has_custom_hours ? formData.operating_hours_start : undefined,
      operating_hours_end: formData.has_custom_hours ? formData.operating_hours_end : undefined,
    };

    const validation = parkingSpaceSchema.safeParse(validationData);
    if (!validation.success) {
      const firstError = validation.error.errors[0];
      toast({
        title: "Validation Error",
        description: firstError.message,
        variant: "destructive",
      });
      return;
    }

    // Set capacities based on vehicle type
    let carCapacity = 0;
    let bikeCapacity = 0;
    let heavyVehicleCapacity = 0;
    const totalSlots = parseInt(formData.total_slots);
    if (!(totalSlots >= 1)) {
      toast({ title: "Missing details", description: "Enter how many slots the space has", variant: "destructive" });
      return;
    }

    if (formData.vehicle_type === "car") {
      carCapacity = totalSlots;
    } else if (formData.vehicle_type === "bike") {
      bikeCapacity = totalSlots;
    } else if (formData.vehicle_type === "lorry") {
      heavyVehicleCapacity = totalSlots;
      if (!monthlyOnly && formData.parking_type === "paid" && !(parseFloat(formData.heavy_vehicle_rate) > 0)) {
        toast({ title: "Missing lorry rate", description: "Enter the hourly rate for lorry parking.", variant: "destructive" });
        return;
      }
    } else {
      // Cars and bikes share the slots. With no limit typed, any slot can take either
      // (so a one-slot space takes a car OR a bike, not "0 cars and 1 bike").
      carCapacity = formData.car_capacity !== "" ? parseInt(formData.car_capacity) : totalSlots;
      bikeCapacity = formData.bike_capacity !== "" ? parseInt(formData.bike_capacity) : totalSlots;
      const bad =
        (!(carCapacity >= 0) || !(bikeCapacity >= 0) || carCapacity > totalSlots || bikeCapacity > totalSlots)
          ? `Cars and bikes can each be 0 to ${totalSlots} (the total slots)`
          : carCapacity === 0 && bikeCapacity === 0
          ? "Allow at least one car or one bike"
          : carCapacity + bikeCapacity < totalSlots
          ? `Cars and bikes together should cover all ${totalSlots} slots`
          : null;
      if (bad) {
        toast({ title: "Check the slots", description: bad, variant: "destructive" });
        return;
      }
    }

    setLoading(true);

    const { error } = await supabase.from("parking_spaces").insert([{
      owner_id: user?.id,
      name: formData.name || "Parking Space",
      description: formData.description,
      address: formData.address.trim(),
      city_id: formData.city_id,
      latitude: formData.latitude,
      longitude: formData.longitude,
      hourly_rate: details.kind === "commercial" || monthlyOnly || formData.parking_type === "free" ? 0 : parseFloat(formData.hourly_rate) || parseFloat(formData.car_rate) || parseFloat(formData.bike_rate) || 0,
      bike_rate: details.kind === "commercial" || monthlyOnly || formData.parking_type === "free" ? 0 : parseFloat(formData.bike_rate) || 0,
      car_rate: details.kind === "commercial" || monthlyOnly || formData.parking_type === "free" ? 0 : parseFloat(formData.car_rate) || 0,
      heavy_vehicle_rate: details.kind === "commercial" || monthlyOnly || formData.parking_type === "free" ? 0 : parseFloat(formData.heavy_vehicle_rate) || 0,
      heavy_vehicle_capacity: heavyVehicleCapacity,
      min_hourly_rate: formData.min_hourly_rate ? parseFloat(formData.min_hourly_rate) : null,
      max_hourly_rate: formData.max_hourly_rate ? parseFloat(formData.max_hourly_rate) : null,
      total_slots: totalSlots,
      available_slots: totalSlots,
      car_capacity: carCapacity,
      bike_capacity: bikeCapacity,
      parking_type: details.kind === "commercial" || monthlyOnly ? "paid" : formData.parking_type,
      ...spaceDetailColumns(details, formData.vehicle_type !== "bike"),
      has_cctv: formData.has_cctv,
      has_ev_charging: formData.has_ev_charging,
      is_available: formData.is_available,
      owner_phone: ownerPhone || null,
      images,
      // No specific hours = open 24/7 (shown as "24/7" on the listing)
      operating_hours_start: formData.has_custom_hours ? formData.operating_hours_start : null,
      operating_hours_end: formData.has_custom_hours ? formData.operating_hours_end : null,
      status: "pending",
      // Monthly pass (columns added in the monthly-pass update)
      monthly_enabled: details.kind === "residential" && formData.monthly_enabled && (monthlyOnly || formData.parking_type === "paid"),
      monthly_car_price: details.kind === "residential" && formData.monthly_enabled && (monthlyOnly || formData.parking_type === "paid") && carCapacity > 0 ? parseFloat(formData.monthly_car_price) : null,
      monthly_bike_price: details.kind === "residential" && formData.monthly_enabled && (monthlyOnly || formData.parking_type === "paid") && bikeCapacity > 0 ? parseFloat(formData.monthly_bike_price) : null,
      monthly_price: details.kind === "residential" && formData.monthly_enabled && (monthlyOnly || formData.parking_type === "paid")
        ? (carCapacity > 0 ? parseFloat(formData.monthly_car_price) : parseFloat(formData.monthly_bike_price)) : null,
    } as never]);

    if (error) {
      if (error.code === "23505") {
        toast({
          title: "Duplicate Location",
          description: "You already have a parking space at this location.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: error.message,
          variant: "destructive",
        });
      }
    } else {
      toast({
        title: "Success!",
        description: settings.autoApproveListings
          ? "Your parking space is now live."
          : "Your parking space has been submitted for review.",
      });
      navigate("/owner/dashboard");
    }

    setLoading(false);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  return (
    <MainLayout>
      <div className="container max-w-2xl py-8">
        <Button
          variant="ghost"
          className="mb-6"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <MapPin className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle>Add Parking Space</CardTitle>
                <CardDescription>
                  List your parking space and start earning
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Location Picker Map */}
              <div className="space-y-2">
                <Label>Select Location on Map *</Label>
                <LocationPickerMap
                  onLocationSelect={handleLocationSelect}
                  initialLat={formData.latitude || undefined}
                  initialLng={formData.longitude || undefined}
                />
              </div>

              {/* Basic Info */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Parking Space Title {req.listing_title ? "*" : "(Optional)"}</Label>
                  <Input
                    id="name"
                    name="name"
                    placeholder="e.g., Downtown Secure Parking"
                    value={formData.name}
                    onChange={handleChange}
                    required={req.listing_title}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">Full Address {req.listing_address ? "*" : ""}</Label>
                  <Textarea
                    id="address"
                    name="address"
                    placeholder="House / building no., street, area, landmark, city, PIN code"
                    value={formData.address}
                    onChange={handleChange}
                    rows={3}
                    required={req.listing_address}
                  />
                  <p className="text-xs text-muted-foreground">
                    Auto-filled from the map. Please check it and add your building number, landmark and PIN code so Space Seekers can find you.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="description">Anything else to tell Space Seekers? {req.listing_description ? "*" : "(optional)"}</Label>
                    {AI_ENABLED && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      onClick={generateDescription}
                      disabled={generating}
                    >
                      {generating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                      )}
                      {generating ? "Writing..." : "Write with AI"}
                    </Button>
                    )}
                  </div>
                  {AI_ENABLED && (
                  <p className="text-xs text-muted-foreground">
                    Let AI turn your space details into a description Space Seekers will find useful. You can always edit it.
                  </p>
                  )}
                  <Textarea
                    id="description"
                    name="description"
                    placeholder="For example: gate closes at 11 pm, narrow lane, security guard at night."
                    value={formData.description}
                    onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value.slice(0, NOTE_MAX) }))}
                    maxLength={NOTE_MAX}
                    rows={3}
                  />
                  <p className="text-right text-xs text-muted-foreground">{formData.description.length}/{NOTE_MAX}</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="state">State *</Label>
                  <select
                    id="state"
                    value={selectedState}
                    onChange={(e) => {
                      setSelectedState(e.target.value);
                      setFormData((prev) => ({ ...prev, city_id: "" }));
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Select a state</option>
                    {states.map((state) => <option key={state} value={state}>{state}</option>)}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="city_id">City *</Label>
                  <CityCombobox
                    cities={citiesInSelectedState}
                    value={formData.city_id || null}
                    onChange={(cityId) => setFormData((prev) => ({ ...prev, city_id: cityId || "" }))}
                    placeholder={selectedState ? "Search cities in selected state..." : "Select a state first"}
                  />
                  {!selectedState && <p className="text-xs text-muted-foreground">Choose a state first to see its cities.</p>}
                </div>
              </div>

              {/* Vehicle Type */}
              <div className="space-y-4">
                <h3 className="font-semibold">Vehicle Type</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { value: "car", label: "Car Only", icon: Car },
                    { value: "bike", label: "Bike Only", icon: Bike },
                    { value: "both", label: "Both", icon: null },
                    { value: "lorry", label: "Lorry Only", icon: Truck },
                  ].filter((type) => !monthlyOnly || type.value !== "lorry").map((type) => (
                    <label
                      key={type.value}
                      className={`flex flex-col items-center justify-center p-4 border rounded-lg cursor-pointer transition-colors ${
                        formData.vehicle_type === type.value
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="vehicle_type"
                        value={type.value}
                        checked={formData.vehicle_type === type.value}
                        onChange={handleChange}
                        className="sr-only"
                      />
                      {type.icon ? (
                        <type.icon className="h-6 w-6 mb-2" />
                      ) : (
                        <div className="flex gap-1 mb-2">
                          <Car className="h-5 w-5" />
                          <Bike className="h-5 w-5" />
                        </div>
                      )}
                      <span className="text-sm font-medium">{type.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* About the space */}
              <div className="space-y-4">
                <h3 className="font-semibold">About the space</h3>
                <SpaceDetailFields
                  value={details}
                  onChange={setDetails}
                  takesCars={formData.vehicle_type !== "bike" && formData.vehicle_type !== "lorry"}
                  showPhoneChoice={false}
                  idPrefix="new-space"
                />
              </div>

              {/* Availability Toggle */}
              <div className="flex items-center justify-between p-4 border rounded-lg">
                <div>
                  <Label htmlFor="is_available" className="text-base">Availability</Label>
                  <p className="text-sm text-muted-foreground">
                    Toggle off to hide from search results
                  </p>
                </div>
                <Switch
                  id="is_available"
                  checked={formData.is_available}
                  onCheckedChange={(checked) =>
                    setFormData((prev) => ({ ...prev, is_available: checked }))
                  }
                />
              </div>

              {/* Parking Type (only when hourly booking is on) */}
              {!monthlyOnly && details.kind !== "commercial" && (
              <div className="space-y-4">
                <h3 className="font-semibold">Parking Type</h3>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { value: "paid", label: "Paid", hint: "Space Seekers pay per hour" },
                    { value: "free", label: "Free", hint: "No charge" },
                  ].map((type) => (
                    <label
                      key={type.value}
                      className={`flex flex-col items-center justify-center gap-0.5 p-4 border-2 rounded-xl cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-ring ${
                        formData.parking_type === type.value
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="parking_type"
                        value={type.value}
                        checked={formData.parking_type === type.value}
                        onChange={handleChange}
                        className="sr-only"
                      />
                      <span className="text-base font-semibold">{type.label}</span>
                      <span className="text-xs text-muted-foreground">{type.hint}</span>
                    </label>
                  ))}
                </div>
              </div>
              )}

              {/* Pricing & Capacity */}
              <div className="space-y-4">
                <h3 className="font-semibold">{details.kind === "commercial" ? "Capacity & location" : monthlyOnly ? "Price & Capacity" : formData.parking_type === "paid" ? "Pricing & Capacity" : "Capacity"}</h3>
                
                {/* Vehicle-specific rates (not needed for free spaces) */}
                {!monthlyOnly && details.kind !== "commercial" && formData.parking_type === "paid" && (
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <p className="text-sm text-muted-foreground">Set hourly rates for each vehicle type</p>
                  
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="bike_rate" className="flex items-center gap-2 min-w-fit">
                      <Bike className="h-4 w-4" />
                      Bike (₹/hr)
                    </Label>
                    <Input
                      id="bike_rate"
                      name="bike_rate"
                      type="number"
                      min="0"
                      placeholder="20"
                      value={formData.bike_rate}
                      onChange={handleChange}
                      className="max-w-[120px]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="car_rate" className="flex items-center gap-2 min-w-fit">
                      <Car className="h-4 w-4" />
                      Car (₹/hr)
                    </Label>
                    <Input
                      id="car_rate"
                      name="car_rate"
                      type="number"
                      min="0"
                      placeholder="50"
                      value={formData.car_rate}
                      onChange={handleChange}
                      className="max-w-[120px]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="heavy_vehicle_rate" className="flex items-center gap-2 min-w-fit">
                      <Truck className="h-4 w-4" /> Lorry (₹/hr)
                    </Label>
                    <Input id="heavy_vehicle_rate" name="heavy_vehicle_rate" type="number" min="0" placeholder="100" value={formData.heavy_vehicle_rate} onChange={handleChange} className="max-w-[120px]" />
                  </div>

                </div>
                )}

                {/* Monthly pass only: separate vehicle prices */}
                {details.kind === "residential" && monthlyOnly && (
                  <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                    <div className="flex items-center justify-between gap-4"><p className="font-medium">Offer a monthly pass?</p><Switch checked={formData.monthly_enabled} onCheckedChange={(v) => setFormData((prev) => ({ ...prev, monthly_enabled: v }))} /></div>
                    {formData.monthly_enabled && <><p className="font-medium">Monthly parking prices (30 days)</p>
                    {formData.vehicle_type !== "bike" && formData.vehicle_type !== "lorry" && <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="monthly_car_price">Car price (₹) *</Label>
                      <Input id="monthly_car_price" name="monthly_car_price" type="number" min="1" placeholder="2500" value={formData.monthly_car_price} onChange={handleChange} className="max-w-[120px]" />
                    </div>}
                    {formData.vehicle_type !== "car" && formData.vehicle_type !== "lorry" && <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="monthly_bike_price">Bike price (₹) *</Label>
                      <Input id="monthly_bike_price" name="monthly_bike_price" type="number" min="1" placeholder="500" value={formData.monthly_bike_price} onChange={handleChange} className="max-w-[120px]" />
                    </div>}
                    <p className="text-xs text-muted-foreground">Set the price for each vehicle type you accept. Each price covers 30 days.</p></>}
                  </div>
                )}

                {/* Monthly pass (paid spaces only) */}
                {!monthlyOnly && details.kind === "residential" && formData.parking_type === "paid" && (
                <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="monthly_enabled" className="font-medium">Offer monthly pass</Label>
                      <p className="text-xs text-muted-foreground mt-0.5">30 days for one vehicle, paid at the start</p>
                    </div>
                    <Switch
                      id="monthly_enabled"
                      checked={formData.monthly_enabled}
                      onCheckedChange={(v) => setFormData((prev) => ({ ...prev, monthly_enabled: v }))}
                    />
                  </div>
                  {formData.monthly_enabled && (
                    <div className="space-y-3">
                      {formData.vehicle_type !== "bike" && formData.vehicle_type !== "lorry" && <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="monthly_car_price">Car · 30 days (₹)</Label>
                        <Input id="monthly_car_price" name="monthly_car_price" type="number" min="1" placeholder="2500" value={formData.monthly_car_price} onChange={handleChange} className="max-w-[120px]" />
                      </div>}
                      {formData.vehicle_type !== "car" && formData.vehicle_type !== "lorry" && <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="monthly_bike_price">Bike · 30 days (₹)</Label>
                        <Input id="monthly_bike_price" name="monthly_bike_price" type="number" min="1" placeholder="500" value={formData.monthly_bike_price} onChange={handleChange} className="max-w-[120px]" />
                      </div>}
                    </div>
                  )}
                </div>
                )}

                {/* Total Slots */}
                <div className="flex items-center justify-between gap-4">
                  <Label htmlFor="total_slots">Total Slots *</Label>
                  <Input
                    id="total_slots"
                    name="total_slots"
                    type="number"
                    min="1"
                    placeholder="10"
                    value={formData.total_slots}
                    onChange={handleChange}
                    required
                    className="max-w-[120px]"
                  />
                </div>

                {/* Vehicle Capacities: only when the space takes both */}
                {formData.vehicle_type === "both" && (
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <p className="text-sm text-muted-foreground">
                    Optional. Leave empty if any slot can take a car or a bike. Fill in to limit how many of each.
                  </p>
                  
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="bike_capacity" className="flex items-center gap-2 min-w-fit">
                      <Bike className="h-4 w-4" />
                      Bike Capacity
                    </Label>
                    <Input
                      id="bike_capacity"
                      name="bike_capacity"
                      type="number"
                      min="0"
                      placeholder="Any"
                      value={formData.bike_capacity}
                      onChange={handleChange}
                      className="max-w-[120px]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="car_capacity" className="flex items-center gap-2 min-w-fit">
                      <Car className="h-4 w-4" />
                      Car Capacity
                    </Label>
                    <Input
                      id="car_capacity"
                      name="car_capacity"
                      type="number"
                      min="0"
                      placeholder="Any"
                      value={formData.car_capacity}
                      onChange={handleChange}
                      className="max-w-[120px]"
                    />
                  </div>

                </div>
                )}

                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <Label htmlFor="has_custom_hours" className="text-base">
                      {req.listing_hours ? "Opening hours *" : "Set opening hours (optional)"}
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      {req.listing_hours ? "Tell Space Seekers when the space is open" : "Leave off if the space is open 24/7"}
                    </p>
                  </div>
                  <Switch
                    id="has_custom_hours"
                    disabled={req.listing_hours}
                    checked={formData.has_custom_hours}
                    onCheckedChange={(checked) =>
                      setFormData((prev) => ({ ...prev, has_custom_hours: checked }))
                    }
                  />
                </div>

                {formData.has_custom_hours && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="operating_hours_start">Opens At</Label>
                    <Input
                      id="operating_hours_start"
                      name="operating_hours_start"
                      type="time"
                      value={formData.operating_hours_start}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="operating_hours_end">Closes At</Label>
                    <Input
                      id="operating_hours_end"
                      name="operating_hours_end"
                      type="time"
                      value={formData.operating_hours_end}
                      onChange={handleChange}
                    />
                  </div>
                </div>
                )}
              </div>

              {/* Contact */}
              <div className="space-y-4">
                <h3 className="font-semibold">Contact</h3>
                <div className="space-y-2">
                  <Label htmlFor="owner_phone">Phone Number {req.listing_phone ? "*" : "(Optional)"}</Label>
                  <Input
                    id="owner_phone"
                    name="owner_phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="98765 43210"
                    value={formData.owner_phone}
                    onChange={handleChange}
                    required={req.listing_phone}
                  />
                </div>
                <PhoneVisibilityChoice
                  value={details.phoneVisibility}
                  onChange={(phoneVisibility) => setDetails((d) => ({ ...d, phoneVisibility }))}
                  idPrefix="new-space"
                />
              </div>

              {/* Photos */}
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold">Photos (Optional)</h3>
                  <p className="text-xs text-muted-foreground">
                    Add up to 5 clear photos (optional). If you skip this, we’ll show an illustration matching your vehicle type. The first uploaded photo is the cover.
                  </p>
                </div>
                {user && <ImageUploader userId={user.id} value={images} onChange={setImages} />}
              </div>

              {/* Amenities */}
              <div className="space-y-4">
                <h3 className="font-semibold">Amenities</h3>
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="has_cctv"
                      checked={formData.has_cctv}
                      onCheckedChange={(checked) =>
                        setFormData((prev) => ({ ...prev, has_cctv: checked as boolean }))
                      }
                    />
                    <label htmlFor="has_cctv" className="text-sm">
                      CCTV Surveillance
                    </label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="has_ev_charging"
                      checked={formData.has_ev_charging}
                      onCheckedChange={(checked) =>
                        setFormData((prev) => ({ ...prev, has_ev_charging: checked as boolean }))
                      }
                    />
                    <label htmlFor="has_ev_charging" className="text-sm">
                      EV Charging Available
                    </label>
                  </div>
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {settings.autoApproveListings ? "Publish Listing" : "Submit for Review"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default AddParkingSpace;
