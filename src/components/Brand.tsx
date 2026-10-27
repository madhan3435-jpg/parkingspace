import { Link } from "react-router-dom";

interface BrandProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  to?: string | null;
  tone?: "default" | "onDark";
  className?: string;
}

const sizes = {
  sm: { box: "h-7 w-7", glyph: 16, text: "text-sm" },
  md: { box: "h-9 w-9", glyph: 20, text: "text-lg" },
  lg: { box: "h-14 w-14", glyph: 30, text: "text-2xl" },
};

/** Custom ParkingSpace mark — a location pin carved into an ember tile,
 *  with a "P" negative-space cut. Replaces the stock car-in-a-box icon. */
export const BrandMark = ({ size = "md" }: { size?: BrandProps["size"] }) => {
  const s = sizes[size ?? "md"];
  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-[30%] bg-gradient-primary shadow-primary ${s.box}`}
    >
      <svg
        width={s.glyph}
        height={s.glyph}
        viewBox="0 0 24 24"
        fill="none"
        className="text-primary-foreground"
      >
        <path
          d="M12 2.5c-3.6 0-6.5 2.8-6.5 6.4 0 4.4 5.4 10.2 6 10.8.3.3.7.3 1 0 .6-.6 6-6.4 6-10.8C18.5 5.3 15.6 2.5 12 2.5Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M10 6.6h2.7c1.5 0 2.6 1 2.6 2.5s-1.1 2.5-2.6 2.5h-1.3v2.2H10V6.6Zm1.4 1.3v2.4h1.2c.7 0 1.2-.5 1.2-1.2s-.5-1.2-1.2-1.2h-1.2Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
};

export const Brand = ({ size = "md", showText = true, to = "/", tone = "default", className = "" }: BrandProps) => {
  const s = sizes[size];
  const textColor = tone === "onDark" ? "text-sidebar-foreground" : "text-foreground";
  const inner = (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <BrandMark size={size} />
      {showText && (
        <span className={`font-display font-bold tracking-tight ${textColor} ${s.text}`}>
          Parking<span className="text-primary">Space</span>
        </span>
      )}
    </span>
  );

  if (to === null) return inner;
  return (
    <Link to={to} className="group inline-flex items-center transition-opacity hover:opacity-90">
      {inner}
    </Link>
  );
};

export default Brand;
