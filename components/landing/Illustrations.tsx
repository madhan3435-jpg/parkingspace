// Original drawings for the business page: a generic 1980s-style Indian sedan
// and a classic commuter motorcycle. Not modelled on any real make or model.

interface VehicleProps {
  className?: string;
  body?: string;
  title?: string;
}

const Wheel = ({ cx, cy, r }: { cx: number; cy: number; r: number }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="#1b2230" />
    <circle cx={cx} cy={cy} r={r * 0.55} fill="#c9ced6" />
    <circle cx={cx} cy={cy} r={r * 0.2} fill="#7a8494" />
  </g>
);

export const RetroSedan = ({ className, body = "#f2efe6", title = "Classic sedan" }: VehicleProps) => (
  <svg viewBox="0 0 320 124" className={className} role="img" aria-label={title}>
    {/* shadow */}
    <ellipse cx="160" cy="112" rx="140" ry="6" fill="#000" opacity="0.25" />
    {/* lower body: long bonnet, long boot, three-box shape */}
    <path
      d="M14 66 Q14 58 24 57 L96 54 L120 26 Q123 22 130 22 L214 22 Q220 22 224 27 L246 54 L298 57 Q308 58 308 68 L308 88 Q308 94 300 94 L20 94 Q14 94 14 88 Z"
      fill={body}
    />
    {/* windows */}
    <path d="M104 55 L124 30 Q126 28 130 28 L166 28 L166 55 Z" fill="#7fa6c9" />
    <path d="M172 55 L172 28 L212 28 Q216 28 218 31 L238 55 Z" fill="#7fa6c9" />
    <path d="M110 53 L124 34 L132 34 L118 53 Z" fill="#fff" opacity="0.35" />
    {/* waistline trim */}
    <rect x="18" y="68" width="288" height="3" fill="#8d96a3" opacity="0.7" />
    {/* door lines and handles */}
    <path d="M168 56 L168 92 M110 58 L110 92 M232 58 L232 92" stroke="#000" strokeOpacity="0.18" strokeWidth="1.5" />
    <rect x="148" y="62" width="12" height="3" rx="1.5" fill="#8d96a3" />
    <rect x="212" y="62" width="12" height="3" rx="1.5" fill="#8d96a3" />
    {/* chrome bumpers */}
    <rect x="6" y="80" width="24" height="7" rx="3" fill="#d7dbe1" />
    <rect x="292" y="80" width="24" height="7" rx="3" fill="#d7dbe1" />
    {/* square headlamp + tail lamp */}
    <rect x="300" y="62" width="8" height="12" rx="1.5" fill="#fff6c8" />
    <rect x="14" y="62" width="7" height="11" rx="1.5" fill="#d84b3a" />
    <Wheel cx={74} cy={94} r={17} />
    <Wheel cx={250} cy={94} r={17} />
  </svg>
);

export const RetroBike = ({ className, body = "#2f6fd6", title = "Classic motorcycle" }: VehicleProps) => (
  <svg viewBox="0 0 230 136" className={className} role="img" aria-label={title}>
    <ellipse cx="115" cy="126" rx="96" ry="5" fill="#000" opacity="0.25" />
    {/* wheels with spokes */}
    {[48, 182].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy={98} r={27} fill="none" stroke="#1b2230" strokeWidth="7" />
        <circle cx={cx} cy={98} r={22} fill="none" stroke="#c9ced6" strokeWidth="1.5" />
        {[0, 30, 60, 90, 120, 150].map((a) => (
          <line
            key={a}
            x1={cx + 22 * Math.cos((a * Math.PI) / 180)}
            y1={98 + 22 * Math.sin((a * Math.PI) / 180)}
            x2={cx - 22 * Math.cos((a * Math.PI) / 180)}
            y2={98 - 22 * Math.sin((a * Math.PI) / 180)}
            stroke="#c9ced6"
            strokeWidth="0.8"
          />
        ))}
        <circle cx={cx} cy={98} r={4} fill="#7a8494" />
      </g>
    ))}
    {/* frame */}
    <path d="M48 98 L92 70 L140 70 L182 98 M92 70 L110 98 L140 70" stroke="#2a3140" strokeWidth="5" fill="none" strokeLinejoin="round" />
    {/* engine block */}
    <rect x="98" y="76" width="34" height="22" rx="4" fill="#5b6472" />
    <path d="M102 80 H128 M102 85 H128 M102 90 H128" stroke="#8d96a3" strokeWidth="1.5" />
    {/* exhaust */}
    <path d="M112 98 Q120 108 150 108 L196 106" stroke="#c9ced6" strokeWidth="5" fill="none" strokeLinecap="round" />
    {/* fork */}
    <path d="M182 98 L164 44" stroke="#c9ced6" strokeWidth="5" strokeLinecap="round" />
    {/* handlebar */}
    <path d="M158 42 L176 36" stroke="#2a3140" strokeWidth="4" strokeLinecap="round" />
    {/* round headlamp */}
    <circle cx="176" cy="54" r="9" fill="#d7dbe1" />
    <circle cx="178" cy="54" r="5.5" fill="#fff6c8" />
    {/* fuel tank */}
    <path d="M106 64 Q110 50 132 50 Q154 50 158 60 Q150 72 128 72 Q110 72 106 64 Z" fill={body} />
    <path d="M118 58 Q132 54 146 58" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" fill="none" />
    {/* seat */}
    <path d="M58 66 Q60 58 72 58 L106 60 L104 68 L62 70 Z" fill="#1b2230" />
    {/* rear mudguard */}
    <path d="M24 86 Q34 64 62 70" stroke={body} strokeWidth="5" fill="none" strokeLinecap="round" />
    {/* front mudguard */}
    <path d="M164 78 Q182 66 200 78" stroke={body} strokeWidth="5" fill="none" strokeLinecap="round" />
    <rect x="20" y="78" width="7" height="5" rx="1" fill="#d84b3a" />
  </svg>
);

/** Hero scene: three painted bays — sedan, bike, and an empty one waiting for a listing. */
export const ParkingBays = ({ className }: { className?: string }) => (
  <div className={className}>
    <div className="relative grid grid-cols-[1.8fr_1fr_1fr] items-stretch gap-0 border-b-4 border-[#f4c430] pb-0">
      {/* bay dividers */}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-[#f4c430]" />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-[#f4c430]" />
      <div className="relative flex flex-col justify-end px-2 pt-8 sm:px-4 sm:pt-12">
        <RetroSedan className="w-full drop-shadow-xl" />
        <span aria-hidden className="absolute inset-y-0 right-0 w-1.5 bg-[#f4c430]" />
      </div>
      <div className="relative flex flex-col justify-end px-2 pt-8 sm:px-3 sm:pt-12">
        <RetroBike className="w-full" />
        <span aria-hidden className="absolute inset-y-0 right-0 w-1.5 bg-[#f4c430]" />
      </div>
      <div className="flex h-full flex-col items-center justify-end px-2 pb-4 pt-8 sm:pt-12">
        <div className="flex aspect-[4/3] w-full max-w-[9rem] flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#f4c430]/70 text-center">
          <span className="text-2xl sm:text-3xl font-bold text-[#f4c430]">P</span>
          <span className="mt-1 px-1.5 text-[10px] sm:text-xs leading-snug text-white/80">Your space could be here</span>
        </div>
      </div>
    </div>
  </div>
);
