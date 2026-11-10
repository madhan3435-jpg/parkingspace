import { BadgeCheck } from "lucide-react";

/** Blue tick for people the admin has verified. */
export const VerifiedTick = ({ show, label = false, className = "" }: { show?: boolean; label?: boolean; className?: string }) => {
  if (!show) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 text-sky-600 dark:text-sky-400 ${className}`}
      title="Verified by TheParkingSpace"
    >
      <BadgeCheck className="h-4 w-4 fill-sky-600 text-white dark:fill-sky-400 dark:text-slate-900" aria-hidden />
      {label ? <span className="text-xs font-semibold">Verified</span> : <span className="sr-only">Verified</span>}
    </span>
  );
};
