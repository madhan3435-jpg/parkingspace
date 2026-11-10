// Night-time parking lot seen from above. Original artwork, no real car models.

interface TopCarProps {
  x: number;
  y: number;
  color: string;
  rotate?: number;
  className?: string;
  lights?: boolean;
}

/** A car seen from directly above, 44 × 88, nose pointing up. */
export const TopCar = ({ x, y, color, rotate = 0, className, lights = false }: TopCarProps) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate} 22 44)`} className={className}>
    {lights && (
      <path d="M8 2 L-14 -70 L58 -70 L36 2 Z" fill="url(#beam)" opacity="0.9" />
    )}
    <rect x="-2" y="4" width="48" height="86" rx="14" fill="#000" opacity="0.45" filter="url(#soft)" />
    <rect x="0" y="0" width="44" height="88" rx="13" fill={color} />
    {/* bonnet crease highlight */}
    <rect x="6" y="4" width="32" height="18" rx="8" fill="#fff" opacity="0.10" />
    {/* windscreen */}
    <path d="M7 26 Q22 19 37 26 L35 38 Q22 34 9 38 Z" fill="#0b1324" opacity="0.85" />
    {/* roof */}
    <rect x="9" y="39" width="26" height="25" rx="5" fill={color} />
    <rect x="11" y="41" width="22" height="9" rx="4" fill="#fff" opacity="0.14" />
    {/* rear window */}
    <path d="M9 65 Q22 69 35 65 L37 74 Q22 79 7 74 Z" fill="#0b1324" opacity="0.8" />
    {/* mirrors */}
    <rect x="-3" y="28" width="5" height="7" rx="2" fill={color} />
    <rect x="42" y="28" width="5" height="7" rx="2" fill={color} />
    {/* head + tail lamps */}
    <rect x="5" y="1" width="9" height="3" rx="1.5" fill="#fff4cf" />
    <rect x="30" y="1" width="9" height="3" rx="1.5" fill="#fff4cf" />
    <rect x="5" y="84" width="9" height="3" rx="1.5" fill="#ff4d3d" />
    <rect x="30" y="84" width="9" height="3" rx="1.5" fill="#ff4d3d" />
  </g>
);

/** A two-wheeler seen from above, 18 × 64. */
export const TopBike = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="1" y="4" width="18" height="62" rx="9" fill="#000" opacity="0.4" filter="url(#soft)" />
    <rect x="6" y="0" width="6" height="16" rx="3" fill="#1c2436" />
    <rect x="6" y="48" width="6" height="16" rx="3" fill="#1c2436" />
    <rect x="-6" y="12" width="30" height="3" rx="1.5" fill="#9aa4b5" />
    <rect x="2" y="14" width="14" height="22" rx="7" fill={color} />
    <rect x="3" y="34" width="12" height="18" rx="5" fill="#0b1324" />
    <circle cx="9" cy="4" r="3" fill="#fff4cf" />
  </g>
);

const BAY_W = 64;
const ROW_TOP = 40;
const ROW_BOTTOM = 300;

export const AerialLot = ({ className }: { className?: string }) => {
  const top = [
    { c: "#c9ced8" }, { c: "#7d1f2b" }, { c: null }, { c: "#e9e6df" }, { c: "#2e4f7a" }, { bike: "#d2a24c" }, { c: "#4b5563" },
  ];
  const bottom = [
    { c: "#e9e6df" }, { bike: "#3b6fd1" }, { c: "#1f3b2f" }, { c: "#c9ced8" }, { c: null, glow: true }, { c: "#8a8f99" }, { c: "#5a2a1a" },
  ];

  return (
    <svg viewBox="0 0 480 440" className={className} role="img" aria-label="A parking lot at night, seen from above. A car drives into the one empty space.">
      <style>{`
        .lot-arrive { transform-box: view-box; transform-origin: 0 0;
          transform: translate(282px, 300px) translate(22px, 44px) rotate(180deg) translate(-22px, -44px); }
        .lot-arrive path { opacity: 0; }
        @media (prefers-reduced-motion: no-preference) {
          .lot-arrive { animation: lot-drive 5.2s cubic-bezier(.45,.05,.3,1) 2s both; }
          .lot-arrive path { animation: lot-beam 5.2s linear 2s both; }
          .lot-bay { animation: lot-pulse 1.6s ease-in-out 3 alternate; }
        }
        @keyframes lot-drive {
          0%   { transform: translate(-110px, 176px) translate(22px, 44px) rotate(90deg)  translate(-22px, -44px); }
          55%  { transform: translate(236px, 176px) translate(22px, 44px) rotate(90deg)  translate(-22px, -44px); }
          78%  { transform: translate(272px, 238px) translate(22px, 44px) rotate(150deg) translate(-22px, -44px); }
          100% { transform: translate(282px, 300px) translate(22px, 44px) rotate(180deg) translate(-22px, -44px); }
        }
        @keyframes lot-beam { 0%, 80% { opacity: .9; } 100% { opacity: 0; } }
        @keyframes lot-pulse { from { opacity: 1; } to { opacity: .45; } }
      `}</style>
      <defs>
        <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <radialGradient id="lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb547" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#ffb547" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#ffb547" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bayGlow" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#ffb547" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffb547" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beam" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#fff2c4" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fff2c4" stopOpacity="0" />
        </linearGradient>
        <pattern id="grain" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="4" fill="#141d30" />
          <circle cx="1" cy="1" r="0.6" fill="#1b2640" />
          <circle cx="3" cy="3" r="0.5" fill="#101828" />
        </pattern>
      </defs>

      {/* asphalt */}
      <rect width="480" height="440" rx="28" fill="url(#grain)" />

      {/* bay lines, top row */}
      {Array.from({ length: 8 }).map((_, i) => (
        <rect key={`t${i}`} x={16 + i * BAY_W} y={ROW_TOP - 18} width="2.5" height="118" fill="#e8ecf3" opacity="0.55" />
      ))}
      {/* bay lines, bottom row */}
      {Array.from({ length: 8 }).map((_, i) => (
        <rect key={`b${i}`} x={16 + i * BAY_W} y={ROW_BOTTOM - 18} width="2.5" height="118" fill="#e8ecf3" opacity="0.55" />
      ))}
      {/* driving lane arrows */}
      {[90, 250, 410].map((x) => (
        <path key={x} d={`M${x + 34} 214 l-16 -8 v5 h-18 v6 h18 v5 z`} fill="#e8ecf3" opacity="0.25" />
      ))}
      <rect x="16" y="219" width="452" height="2" fill="#e8ecf3" opacity="0.12" strokeDasharray="6 6" />

      {/* parked vehicles */}
      {top.map((v, i) => {
        const x = 16 + i * BAY_W + 10;
        if ("bike" in v && v.bike) return <TopBike key={`tv${i}`} x={x + 13} y={ROW_TOP + 10} color={v.bike} />;
        return v.c ? <TopCar key={`tv${i}`} x={x} y={ROW_TOP} color={v.c} /> : null;
      })}
      {bottom.map((v, i) => {
        const x = 16 + i * BAY_W + 10;
        if ("bike" in v && v.bike) return <TopBike key={`bv${i}`} x={x + 13} y={ROW_BOTTOM + 14} color={v.bike} />;
        if (v.c) return <TopCar key={`bv${i}`} x={x} y={ROW_BOTTOM} color={v.c} rotate={180} />;
        return null;
      })}

      {/* the empty, glowing bay */}
      <g className="lot-bay">
        <rect x={16 + 4 * BAY_W + 3} y={ROW_BOTTOM - 16} width={BAY_W - 4} height="114" fill="url(#bayGlow)" />
        <rect x={16 + 4 * BAY_W + 6} y={ROW_BOTTOM - 12} width={BAY_W - 10} height="106" rx="6" fill="none" stroke="#ffb547" strokeWidth="2" strokeDasharray="7 5" />
        <text x={16 + 4 * BAY_W + BAY_W / 2 + 1} y={ROW_BOTTOM + 52} textAnchor="middle" fontSize="30" fontWeight="800" fill="#ffb547" fontFamily="'Bricolage Grotesque', Inter, sans-serif">P</text>
      </g>

      {/* the arriving car: drives along the lane, then turns into the bay */}
      <g className="lot-arrive">
        <TopCar x={0} y={0} color="#f5f3ee" lights />
      </g>

      {/* streetlights */}
      {[[40, 214], [440, 214], [240, 6]].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <circle cx={cx} cy={cy} r="120" fill="url(#lamp)" />
          <circle cx={cx} cy={cy} r="5" fill="#ffe2a8" />
        </g>
      ))}
    </svg>
  );
};
