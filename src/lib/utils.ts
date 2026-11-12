import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Tidies a name or address typed by a person, for showing only:
 * "hyderabad,telangana" → "Hyderabad, Telangana". Text that already has
 * capital letters keeps them (so "HITEC City" stays as typed).
 */
export function tidyText(text?: string | null): string {
  if (!text) return "";
  let t = text.trim().replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/,\s*$/, "");
  if (t === t.toLowerCase()) t = t.replace(/(^|[\s(/-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  return t;
}
