import { memo } from "react";
import { Loader2 } from "lucide-react";

interface PullToRefreshIndicatorProps {
  indicatorStyle: React.CSSProperties;
  progress: number;
  refreshing: boolean;
}

const PullToRefreshIndicator = memo(({ indicatorStyle, progress, refreshing }: PullToRefreshIndicatorProps) => {
  if (indicatorStyle.height === "0px" && !refreshing) return null;

  return (
    <div style={indicatorStyle} className="flex items-center justify-center bg-muted/30">
      <div
        className="flex flex-col items-center gap-1"
        style={{
          opacity: Math.max(progress, refreshing ? 1 : 0),
          transform: `scale(${0.5 + progress * 0.5})`,
          transition: "opacity 0.2s, transform 0.2s",
        }}
      >
        <Loader2
          className={`h-5 w-5 text-primary ${refreshing ? "animate-spin" : ""}`}
          style={{
            transform: refreshing ? undefined : `rotate(${progress * 360}deg)`,
            transition: refreshing ? undefined : "transform 0.1s linear",
          }}
        />
        <span className="text-[10px] text-muted-foreground font-medium">
          {refreshing ? "Refreshing…" : progress >= 1 ? "Release to refresh" : "Pull to refresh"}
        </span>
      </div>
    </div>
  );
});

PullToRefreshIndicator.displayName = "PullToRefreshIndicator";

export default PullToRefreshIndicator;
