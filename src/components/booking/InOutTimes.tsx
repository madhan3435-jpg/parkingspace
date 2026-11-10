import { format, isSameDay } from "date-fns";

const fmt = (iso: string) => {
  const d = new Date(iso);
  return isSameDay(d, new Date()) ? format(d, "h:mm a") : format(d, "d MMM, h:mm a");
};

/** In time / out time, shown instead of a running timer. */
export const InOutTimes = ({ inAt, outAt }: { inAt: string | null; outAt: string | null }) => (
  <dl className="grid grid-cols-2 gap-2 text-center">
    <div className="rounded-xl bg-muted p-3">
      <dt className="text-xs text-muted-foreground">In time</dt>
      <dd className="mt-0.5 text-lg font-bold tabular-nums">{inAt ? fmt(inAt) : "–"}</dd>
    </div>
    <div className="rounded-xl bg-muted p-3">
      <dt className="text-xs text-muted-foreground">Out time</dt>
      <dd className={`mt-0.5 text-lg font-bold tabular-nums ${outAt ? "" : "text-muted-foreground"}`}>
        {outAt ? fmt(outAt) : "Not yet"}
      </dd>
    </div>
  </dl>
);
