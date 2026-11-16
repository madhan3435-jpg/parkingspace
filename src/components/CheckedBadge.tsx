import { ShieldCheck } from "lucide-react";

/**
 * "Checked by TheParkingSpace": the admin has checked that this space is real.
 * It is about the space, separate from the blue tick on a person.
 */
export const CheckedBadge = ({ show, small = false }: { show?: boolean | null; small?: boolean }) => {
  if (!show) return null;
  return (
    <span
      className={`inline-flex max-w-full overflow-hidden text-ellipsis whitespace-nowrap items-center gap-1 rounded-full bg-emerald-100 font-semibold text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200 ${
        small ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <ShieldCheck className={small ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
      Checked by TheParkingSpace
    </span>
  );
};

export default CheckedBadge;
