import { z } from "zod";

// Phone validation (India format)
export const phoneSchema = z
  .string()
  .regex(/^(\+91)?[6-9]\d{9}$/, "Invalid phone number format. Use +91XXXXXXXXXX or 10 digits starting with 6-9");

/**
 * Turns user input like "098765 43210", "+91-98765-43210" or "9876543210"
 * into the stored format "+919876543210". Returns "" for empty input and
 * leaves anything unrecognisable as-is so the schema can reject it.
 */
export function normalizeIndianPhone(input: string | null | undefined): string {
  if (!input) return "";
  const digits = input.replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return input.trim();
}

export const PHONE_ERROR = "Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9)";

// Coordinate validation
export const latitudeSchema = z
  .number()
  .min(-90, "Latitude must be between -90 and 90")
  .max(90, "Latitude must be between -90 and 90");

export const longitudeSchema = z
  .number()
  .min(-180, "Longitude must be between -180 and 180")
  .max(180, "Longitude must be between -180 and 180");

// Price validation
export const priceSchema = z
  .number()
  .min(0, "Price must be a positive number")
  .max(10000, "Price seems too high. Please verify.");

// Parking space form validation
export const parkingSpaceSchema = z.object({
  name: z.string().max(200, "Name is too long").optional(),
  description: z.string().max(1000, "Description is too long").optional(),
  address: z.string().trim().min(15, "Please enter the full address, including building, street, area and PIN code").max(500, "Address is too long"),
  city_id: z.string().uuid("Please select a valid city"),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  hourly_rate: priceSchema,
  min_hourly_rate: priceSchema.optional().nullable(),
  max_hourly_rate: priceSchema.optional().nullable(),
  total_slots: z.number().int().min(1, "At least 1 slot is required").max(1000, "Too many slots"),
  car_capacity: z.number().int().min(0).max(1000).optional(),
  bike_capacity: z.number().int().min(0).max(1000).optional(),
  parking_type: z.enum(["paid", "free", "government", "mall", "hotel", "highway", "restaurant"]),
  owner_phone: z.string().min(1, "Phone number is required").refine(
    (val) => phoneSchema.safeParse(val).success,
    PHONE_ERROR
  ),
  operating_hours_start: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format").optional(),
  operating_hours_end: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format").optional(),
});

// Government ID validation
export const govtIdSchema = z.object({
  type: z.enum(["aadhaar", "pan", "driving_license", "voter_id", "passport"]),
  number: z.string().min(1, "ID number is required"),
}).refine((data) => {
  if (data.type === "aadhaar") {
    return /^\d{12}$/.test(data.number.replace(/\s/g, ""));
  }
  if (data.type === "pan") {
    return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(data.number.toUpperCase());
  }
  // Basic validation for other ID types
  return data.number.length >= 5 && data.number.length <= 20;
}, {
  message: "Invalid ID number format for the selected ID type",
});

// Booking validation
export const bookingSchema = z.object({
  parking_space_id: z.string().uuid("Invalid parking space"),
  start_time: z.string().datetime("Invalid start time"),
  end_time: z.string().datetime("Invalid end time"),
  hours: z.number().int().min(1, "Minimum 1 hour booking").max(24, "Maximum 24 hours booking"),
  vehicle_id: z.string().uuid("Please select a vehicle").optional(),
});

// User profile validation
export const profileSchema = z.object({
  full_name: z.string().min(2, "Name is too short").max(100, "Name is too long"),
  phone: z.string().min(1, "Phone number is required").refine(
    (val) => phoneSchema.safeParse(val).success,
    PHONE_ERROR
  ),
});

// Sanitize input to prevent XSS
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

// Validate and sanitize URL parameters
export function validateUrlParam(param: string | null, maxLength = 100): string | null {
  if (!param) return null;
  if (param.length > maxLength) return null;
  // Only allow alphanumeric, hyphens, and underscores
  if (!/^[a-zA-Z0-9_-]+$/.test(param)) return null;
  return param;
}
