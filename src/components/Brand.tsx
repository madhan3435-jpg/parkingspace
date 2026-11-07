import { Link } from "react-router-dom";
import logo from "@/assets/parkingspace_logo.png.asset.json";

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

export const BrandMark = ({ size = "md" }: { size?: BrandProps["size"] }) => {
  const s = sizes[size ?? "md"];
  return (
    <img
      src={logo.url}
      alt=""
      aria-hidden="true"
      className={`inline-block shrink-0 object-contain ${s.box}`}
    />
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
