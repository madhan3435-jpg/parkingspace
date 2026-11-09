import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { rpc } from "@/lib/rpc";
import { StarRating } from "@/components/rating/StarRating";

interface Feedback {
  average: number | null;
  total: number;
  latest: { stars: number; comment: string | null; updated_at: string; name: string }[];
}

/** Admin: what people think of the app ("Rate the app"). */
export const AppFeedbackCard = () => {
  const [data, setData] = useState<Feedback | null>(null);

  useEffect(() => {
    rpc("admin_app_feedback").then(({ data }: { data: Feedback | null }) => setData(data), () => undefined);
  }, []);

  if (!data) return null;

  return (
    <Card className="bg-card border-border mt-4">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-foreground">App rating</CardTitle>
        <CardDescription className="text-xs">From "Rate the app" in the menu and Profile</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {data.total === 0 ? (
          <p className="text-sm text-muted-foreground">No ratings yet.</p>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <p className="text-3xl font-bold text-foreground">{data.average}</p>
              <div>
                <StarRating value={Number(data.average)} size="sm" />
                <p className="text-xs text-muted-foreground">{data.total} rating{data.total > 1 ? "s" : ""}</p>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {data.latest.map((f, i) => (
                <li key={i} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-foreground truncate">{f.name}</span>
                    <StarRating value={f.stars} size="sm" />
                  </div>
                  {f.comment && <p className="text-sm text-muted-foreground mt-0.5">{f.comment}</p>}
                  <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                    {formatDistanceToNow(new Date(f.updated_at), { addSuffix: true })}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
};
