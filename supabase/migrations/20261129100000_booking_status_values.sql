-- Booking workflow: introduce distinct terminal states without changing pricing.
-- This migration is intentionally isolated from production until approved.
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'expired';
