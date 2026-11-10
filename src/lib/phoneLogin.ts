import { normalizeIndianPhone } from "@/lib/validation";

/**
 * People can sign up with only a mobile number. Supabase still needs an
 * email-style login, so we use a hidden address that is never a real mailbox.
 */
export const PHONE_LOGIN_DOMAIN = "phone.theparkingspace.in";

/** "+919876543210" → "919876543210@phone.theparkingspace.in" */
export const phoneLoginEmail = (phone: string) =>
  `${normalizeIndianPhone(phone).replace(/\D/g, "")}@${PHONE_LOGIN_DOMAIN}`;

export const isPhoneLoginEmail = (email?: string | null) =>
  !!email && email.toLowerCase().endsWith(`@${PHONE_LOGIN_DOMAIN}`);

/** The real email, or "" for mobile-only accounts. */
export const realEmail = (email?: string | null) => (email && !isPhoneLoginEmail(email) ? email : "");

/** True when the login box holds a mobile number rather than an email. */
export const looksLikePhone = (value: string) => !value.includes("@") && /^[+\d\s()-]{10,}$/.test(value.trim());
