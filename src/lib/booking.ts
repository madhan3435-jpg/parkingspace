import { useEffect, useState } from "react";

/** Fields every booking step screen needs. */
export interface BookingTimes {
  status: "pending" | "confirmed" | "active" | "completed" | "cancelled" | "rejected" | "expired";
  checked_in_at: string | null;
  checked_out_at: string | null;
  paid_at: string | null;
  hourly_total: number | null;
  fee_percent: number | null;
  is_free: boolean | null;
  total_amount: number;
  hours: number;
  billed_minutes?: number | null;
  booking_type?: "hourly" | "monthly" | null;
}

/** Monthly pass (30 days, code only on the first day, paid up front) */
export const isMonthly = (b: Pick<BookingTimes, "booking_type">) => b.booking_type === "monthly";

/** "9 Dec" */
export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Same rule as the database: 30-minute blocks, rounded up, minimum 30 minutes. */
export const minutesCharged = (checkedInAt: string, now = Date.now()) => {
  const minutes = (now - new Date(checkedInAt).getTime()) / 60000;
  return Math.max(1, Math.ceil(minutes / 30)) * 30;
};

/** 30 → "30 min", 60 → "1 hour", 90 → "1h 30m" */
export const formatMinutes = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} min`;
  if (!m) return `${h} hour${h > 1 ? "s" : ""}`;
  return `${h}h ${m}m`;
};

/** What a finished booking was billed for. Older bookings only have whole hours. */
export const billedLabel = (b: Pick<BookingTimes, "billed_minutes" | "hours">) =>
  formatMinutes(b.billed_minutes ?? b.hours * 60);

/** What the driver owes so far while parked (includes the platform fee). */
export const chargeSoFar = (b: BookingTimes, now = Date.now()) => {
  if (b.is_free || !b.checked_in_at) return 0;
  const amount = (Number(b.hourly_total ?? 0) * minutesCharged(b.checked_in_at, now)) / 60;
  const fee = Math.round(amount * Number(b.fee_percent ?? 0)) / 100;
  return Math.round((amount + fee) * 100) / 100;
};

export const isFreeBooking = (b: BookingTimes) => !!b.is_free || Number(b.total_amount) === 0;

/** "1:05:09" style elapsed time. */
export const formatElapsed = (fromIso: string, now = Date.now()) => {
  const total = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

/** "1h 5m" / "45m" between two times. */
export const formatDuration = (fromIso: string, toIso: string) => {
  const mins = Math.max(0, Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000));
  const h = Math.floor(mins / 60);
  return h ? `${h}h ${mins % 60}m` : `${mins}m`;
};

export const formatRupees = (n: number) =>
  `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Re-renders every second while `on` is true (for running timers). */
export const useNow = (on: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
};

/** Booking is still "on screen" for the driver/owner (needs their next action). */
export const needsAction = (b: BookingTimes, recentMs = 30 * 60 * 1000) => {
  if (b.status === "pending" || b.status === "confirmed" || b.status === "active") return true;
  if (b.status !== "completed") return false;
  if (!b.paid_at) return true;
  if (b.booking_type === "monthly") return false;
  // Keep a just-finished booking visible for a little while ("you're done")
  return !!b.checked_out_at && Date.now() - new Date(b.checked_out_at).getTime() < recentMs;
};
