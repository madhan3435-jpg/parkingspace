/** "Good morning" / "Good afternoon" / "Good evening" by Indian time. */
export const timeGreeting = (now = new Date()) => {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now),
  );
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
};

/** First name for greetings; falls back to the email name. */
export const firstName = (fullName?: string | null, email?: string | null) =>
  (fullName || "").trim().split(/\s+/)[0] || (email || "").split("@")[0] || "";
