// Street at night: an apartment building with one empty parking bay beside it.
// A car drives in from the left and parks there. Original artwork, no real car models.
// The picture is 1600 wide and anchored to the bottom-right, so on a phone you see
// the building and the bay, and on a wide screen you see the whole street.

const GROUND = 440;

// Which flats have their lights on, top floor first
const FLOORS = [
  [true, false, true],
  [false, true, false],
  [true, true, false],
  [false, false, true],
];
const WINDOW_X = [1312, 1390, 1468];

const SKYLINE_FAR = "M0 440 V384 H70 V374 H150 V392 H215 V372 H262 V366 H318 V372 H344 V396 H430 V378 H520 V370 H556 V386 H640 V402 H716 V372 H800 V380 H850 V330 H930 V356 H990 V440 Z";
const SKYLINE_NEAR = "M0 440 V402 H96 V384 H190 V410 H300 V376 H372 V362 H424 V376 H470 V412 H600 V390 H690 V414 H800 V396 H880 V440 Z";

export const ApartmentScene = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 1600 520"
    preserveAspectRatio="xMaxYMax slice"
    className={className}
    role="img"
    aria-label="A street at night. A car drives up and parks in the empty space next to an apartment building."
  >
    <style>{`
      .landing-animations-ready .apt-beam, .landing-animations-ready .apt-newlight-off { opacity: 0; }
      .landing-animations-ready .apt-wheel { transform-box: fill-box; transform-origin: center; }
      @media (prefers-reduced-motion: no-preference) {
        .landing-animations-ready .apt-car   { animation: apt-drive 11s infinite; }
        .landing-animations-ready .apt-wheel { animation: apt-spin 11s infinite; }
        .landing-animations-ready .apt-beam  { animation: apt-beam 11s linear infinite; }
        .landing-animations-ready .apt-pill  { animation: apt-pill 11s linear infinite; transform-box: fill-box; transform-origin: center bottom; }
        .landing-animations-ready .apt-bay   { animation: apt-bay 11s linear infinite; }
        .landing-animations-ready .apt-newlight { animation: apt-newlight 11s linear infinite; }
        .landing-animations-ready .apt-star  { animation: apt-twinkle 4s ease-in-out infinite alternate; }
      }
      @keyframes apt-drive {
        0%    { transform: translateX(-1320px); opacity: 0; animation-timing-function: cubic-bezier(.16,.62,.22,1); }
        3%    { opacity: 1; }
        40%   { transform: translateX(0); opacity: 1; }
        89%   { transform: translateX(0); opacity: 1; }
        95%   { transform: translateX(0); opacity: 0; }
        95.1% { transform: translateX(-1320px); opacity: 0; }
        100%  { transform: translateX(-1320px); opacity: 0; }
      }
      @keyframes apt-spin {
        0%   { transform: rotate(0deg); animation-timing-function: cubic-bezier(.16,.62,.22,1); }
        40%  { transform: rotate(5040deg); }
        100% { transform: rotate(5040deg); }
      }
      @keyframes apt-beam {
        0%, 40% { opacity: 1; }
        47%, 100% { opacity: 0; }
      }
      @keyframes apt-pill {
        0%, 44% { opacity: 0; transform: translateY(8px) scale(.9); }
        49%, 88% { opacity: 1; transform: none; }
        93%, 100% { opacity: 0; transform: none; }
      }
      @keyframes apt-bay {
        0%, 12%, 24%, 36% { opacity: 1; }
        6%, 18%, 30% { opacity: .35; }
        46%, 92% { opacity: .25; }
        100% { opacity: 1; }
      }
      @keyframes apt-newlight {
        0%, 56% { opacity: 0; }
        59%, 93% { opacity: 1; }
        97%, 100% { opacity: 0; }
      }
      @keyframes apt-twinkle { from { opacity: .25; } to { opacity: .9; } }
    `}</style>

    <defs>
      <linearGradient id="apt-lit" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFD98F" />
        <stop offset="1" stopColor="#FFB547" />
      </linearGradient>
      <linearGradient id="apt-wall" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#2B3A5E" />
        <stop offset="1" stopColor="#22304F" />
      </linearGradient>
      <linearGradient id="apt-cone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFB547" stopOpacity=".42" />
        <stop offset="1" stopColor="#FFB547" stopOpacity=".03" />
      </linearGradient>
      <linearGradient id="apt-headlight" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#FFF2C4" stopOpacity=".7" />
        <stop offset="1" stopColor="#FFF2C4" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="apt-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FBF9F4" />
        <stop offset="1" stopColor="#CFCBC2" />
      </linearGradient>
      <radialGradient id="apt-moonglow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#FFE9B8" stopOpacity=".35" />
        <stop offset="1" stopColor="#FFE9B8" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="apt-pool" cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#FFB547" stopOpacity=".5" />
        <stop offset="1" stopColor="#FFB547" stopOpacity="0" />
      </radialGradient>
      <pattern id="apt-rail" width="6" height="12" patternUnits="userSpaceOnUse">
        <rect x="2.2" width="1.6" height="12" fill="#8FA0C4" />
      </pattern>
    </defs>

    {/* sky details */}
    {[[1010, 60], [1076, 168], [1196, 40], [960, 132], [1570, 52], [1214, 196], [1050, 24]].map(([cx, cy], i) => (
      <circle key={i} className="apt-star" cx={cx} cy={cy} r={i % 3 === 0 ? 1.8 : 1.2} fill="#DCE6FF" opacity=".6" style={{ animationDelay: `${i * 0.45}s` }} />
    ))}
    <circle cx="1140" cy="104" r="62" fill="url(#apt-moonglow)" />
    <circle cx="1140" cy="104" r="20" fill="#FFE9B8" />
    <circle cx="1148" cy="98" r="18" fill="#0E182B" opacity=".28" />

    {/* far city */}
    <path d={SKYLINE_FAR} fill="#152039" />
    <path d={SKYLINE_NEAR} fill="#1A2744" />
    {[[232, 382], [286, 376], [300, 388], [866, 344], [884, 358], [904, 344], [536, 380], [92, 384], [732, 382], [448, 390], [128, 402]].map(([x, y], i) => (
      <rect key={i} x={x} y={y} width="5" height="7" fill="#FFC766" opacity={i % 2 ? 0.55 : 0.8} />
    ))}

    {/* compound wall and tree behind the bay */}
    <rect x="1002" y="352" width="8" height="52" fill="#101A2F" />
    <circle cx="1006" cy="322" r="46" fill="#14283F" />
    <circle cx="976" cy="346" r="30" fill="#14283F" />
    <circle cx="1040" cy="344" r="28" fill="#183250" />
    <circle cx="1014" cy="304" r="26" fill="#183250" />
    <rect x="944" y="404" width="308" height="36" fill="#1B2643" />
    <rect x="940" y="398" width="316" height="7" rx="2" fill="#2C3B60" />
    {[980, 1030, 1080, 1130, 1180, 1230].map((x) => (
      <rect key={x} x={x} y="405" width="2" height="35" fill="#141D35" />
    ))}

    {/* ── the apartment building ── */}
    <g>
      {/* roof: stair room, antenna, water tank */}
      <rect x="1262" y="84" width="58" height="34" fill="#22304F" />
      <rect x="1258" y="80" width="66" height="6" fill="#33446C" />
      <rect x="1280" y="96" width="14" height="22" fill="#141D35" />
      <rect x="1346" y="72" width="2.5" height="46" fill="#33446C" />
      <path d="M1338 78 q10 -14 22 -2" fill="none" stroke="#5A6C96" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="1456" y="100" width="4" height="18" fill="#33446C" />
      <rect x="1496" y="100" width="4" height="18" fill="#33446C" />
      <rect x="1448" y="62" width="60" height="40" rx="9" fill="#1D2A49" />
      <rect x="1448" y="74" width="60" height="2" fill="#2C3B60" />
      <rect x="1448" y="88" width="60" height="2" fill="#2C3B60" />
      <rect x="1468" y="56" width="20" height="8" rx="3" fill="#1D2A49" />
      <rect x="1242" y="112" width="306" height="10" rx="2" fill="#3A4C78" />

      {/* body */}
      <rect x="1250" y="122" width="290" height="318" fill="url(#apt-wall)" />
      {/* stair core */}
      <rect x="1250" y="122" width="44" height="318" fill="#2F3F66" />
      {[0, 1, 2, 3].map((f) => (
        <rect key={f} x="1266" y={136 + f * 62} width="12" height="30" rx="2" fill="#FFC766" opacity={f === 2 ? 0.75 : 0.28} />
      ))}

      {/* floors */}
      {FLOORS.map((row, f) => {
        const top = 122 + f * 62;
        return (
          <g key={f}>
            <rect x="1294" y={top + 58} width="250" height="4" fill="#3A4C78" />
            {row.map((lit, c) => {
              const x = WINDOW_X[c];
              const turnsOn = f === 1 && c === 0;
              return (
                <g key={c}>
                  <rect x={x} y={top + 12} width="54" height="36" rx="3" fill="#141D35" />
                  {lit && <rect x={x} y={top + 12} width="54" height="36" rx="3" fill="url(#apt-lit)" />}
                  {turnsOn && <rect className="apt-newlight" x={x} y={top + 12} width="54" height="36" rx="3" fill="url(#apt-lit)" />}
                  {/* window frame + curtain line */}
                  <rect x={x + 26} y={top + 12} width="2" height="36" fill="#22304F" opacity=".7" />
                  {/* balcony */}
                  <rect x={x - 6} y={top + 40} width="66" height="2.5" fill="#A9B8DA" />
                  <rect x={x - 6} y={top + 42} width="66" height="16" fill="url(#apt-rail)" opacity=".8" />
                </g>
              );
            })}
          </g>
        );
      })}
      {/* small lived-in details */}
      <rect x="1528" y="212" width="14" height="10" rx="1.5" fill="#3A4C78" />
      <rect x="1528" y="336" width="14" height="10" rx="1.5" fill="#3A4C78" />
      <circle cx="1400" cy="286" r="6" fill="#1F6B4F" />
      <circle cx="1407" cy="282" r="5" fill="#27835F" />

      {/* ground floor: window, lit entrance, window */}
      <rect x="1250" y="370" width="290" height="4" fill="#3A4C78" />
      <rect x="1312" y="388" width="50" height="30" rx="3" fill="#141D35" />
      <path d="M1322 388 v30 M1337 388 v30 M1352 388 v30" stroke="#33446C" strokeWidth="1.5" />
      <rect x="1378" y="374" width="84" height="6" rx="2" fill="#4A5E8E" />
      <rect x="1390" y="384" width="60" height="56" rx="3" fill="url(#apt-lit)" opacity=".92" />
      <rect x="1419" y="384" width="2.5" height="56" fill="#22304F" />
      <ellipse cx="1420" cy="444" rx="70" ry="9" fill="url(#apt-pool)" opacity=".7" />
      <rect x="1478" y="388" width="50" height="30" rx="3" fill="#141D35" />
      <path d="M1488 388 v30 M1503 388 v30 M1518 388 v30" stroke="#33446C" strokeWidth="1.5" />
    </g>

    {/* tree on the far side */}
    <rect x="1572" y="370" width="7" height="70" fill="#101A2F" />
    <circle cx="1576" cy="346" r="36" fill="#14283F" />
    <circle cx="1596" cy="372" r="24" fill="#183250" />

    {/* street light over the bay */}
    <path d="M1076 232 L1024 440 L1250 440 L1122 232 Z" fill="url(#apt-cone)" />
    <rect x="1022" y="214" width="6" height="226" rx="2" fill="#33446C" />
    <path d="M1025 218 q4 -18 44 -12" fill="none" stroke="#33446C" strokeWidth="6" strokeLinecap="round" />
    <rect x="1066" y="202" width="62" height="12" rx="6" fill="#33446C" />
    <rect x="1076" y="212" width="46" height="5" rx="2.5" fill="#FFE2A8" />
    <ellipse cx="1140" cy="446" rx="118" ry="10" fill="url(#apt-pool)" />

    {/* P board on the wall */}
    <rect x="1166" y="350" width="5" height="50" fill="#33446C" />
    <rect x="1148" y="304" width="42" height="48" rx="8" fill="#2563EB" />
    <rect x="1148" y="304" width="42" height="48" rx="8" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="1.5" />
    <text x="1169" y="340" textAnchor="middle" fontSize="33" fontWeight="800" fill="#fff" fontFamily="'Bricolage Grotesque', Inter, sans-serif">P</text>

    {/* pavement and road */}
    <rect x="0" y={GROUND} width="1600" height="12" fill="#2A3759" />
    <rect x="0" y={GROUND + 12} width="1600" height="68" fill="#111A2E" />
    {Array.from({ length: 16 }).map((_, i) => (
      <rect key={i} x={20 + i * 104} y="486" width="52" height="4" rx="2" fill="#DCE6FF" opacity=".16" />
    ))}

    {/* the empty bay, painted on the kerb */}
    <g className="apt-bay" opacity=".25">
      <rect x="1040" y={GROUND + 2} width="204" height="5" rx="2.5" fill="none" stroke="#FFB547" strokeWidth="2.5" strokeDasharray="14 9" />
    </g>

    {/* ── the car (parks with its nose at x = 1228) ── */}
    <g className="apt-car">
      <g transform={`translate(1058 ${GROUND + 6})`}>
        <path className="apt-beam" d="M166 -43 L330 -78 L330 0 L166 -34 Z" fill="url(#apt-headlight)" />
        <ellipse cx="86" cy="2" rx="88" ry="6" fill="#000" opacity=".4" />
        {/* body */}
        <path
          d="M5 -20 V-42 Q6 -52 18 -54 L36 -58 Q52 -82 76 -84 H104 Q122 -83 136 -64 L143 -56 L158 -52 Q169 -48 169 -37 V-22 Q169 -17 163 -17 H10 Q5 -17 5 -20 Z"
          fill="url(#apt-body)"
        />
        {/* lower sill */}
        <path d="M10 -24 H164 V-20 Q164 -17 160 -17 H12 Q10 -17 10 -20 Z" fill="#9B978E" />
        {/* glass */}
        <path d="M45 -58 Q57 -76 77 -77 H88 V-58 Z" fill="#101A30" />
        <path d="M94 -77 H104 Q118 -76 129 -62 L132 -58 H94 Z" fill="#101A30" />
        <path d="M52 -62 Q60 -73 76 -74" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="2" strokeLinecap="round" />
        {/* door line, handle, mirror */}
        <path d="M91 -58 V-22" stroke="#B9B5AC" strokeWidth="1.5" />
        <rect x="98" y="-50" width="12" height="3" rx="1.5" fill="#9B978E" />
        <rect x="128" y="-62" width="9" height="6" rx="2.5" fill="#E6E2D9" />
        {/* lamps */}
        <rect x="160" y="-46" width="9" height="7" rx="3" fill="#FFF2C4" />
        <rect x="5" y="-48" width="6" height="9" rx="2.5" fill="#FF5A47" />
        {/* wheels */}
        {[40, 132].map((wx) => (
          <g key={wx}>
            <circle cx={wx} cy="-15" r="19" fill="#0E182B" />
            <g className="apt-wheel">
              <circle cx={wx} cy="-15" r="15" fill="#0A0F1C" />
              <circle cx={wx} cy="-15" r="8.5" fill="#B8BECB" />
              <path d={`M${wx - 8.5} -15 H${wx + 8.5} M${wx} -23.5 V-6.5`} stroke="#5E6678" strokeWidth="2" />
              <circle cx={wx} cy="-15" r="2.4" fill="#5E6678" />
            </g>
          </g>
        ))}
      </g>
    </g>

    {/* "Parked" confirmation */}
    <g className="apt-pill">
      <rect x="1034" y="296" width="106" height="34" rx="17" fill="#FFB547" />
      <circle cx="1053" cy="313" r="9" fill="#0F1A2E" />
      <path d="M1048.5 313.2 l3.2 3.3 l5.6 -6.4" fill="none" stroke="#FFB547" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="1097" y="318.5" textAnchor="middle" fontSize="15.5" fontWeight="700" fill="#0F1A2E" fontFamily="Inter, system-ui, sans-serif">Parked</text>
    </g>
  </svg>
);
