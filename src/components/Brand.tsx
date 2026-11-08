import { Link } from "react-router-dom";
// Logo file lives in /public/logo.png (served from your own site, not Lovable)
const LOGO_URL = "/logo.png";

interface BrandProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  to?: string | null;
  tone?: "default" | "onDark";
  className?: string;
}

const sizes = {
  sm: { box: "h-10 w-10", text: "text-sm" },
  md: { box: "h-12 w-12", text: "text-lg" },
  lg: { box: "h-20 w-20", text: "text-2xl" },
};

export const BrandMark = ({ size = "md" }: { size?: BrandProps["size"] }) => {
  const s = sizes[size ?? "md"];
  return (
    <img
      src={LOGO_URL}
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
          TheParking<span className="text-primary">Space</span>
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
