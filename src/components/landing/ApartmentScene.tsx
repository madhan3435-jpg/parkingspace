// Static, screenshot-inspired black Hindustan Contessa illustration for the public landing hero.
// Kept intentionally still so the car is prominent and easy to recognise on mobile.
export const ApartmentScene = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 900 440"
    preserveAspectRatio="xMidYMid meet"
    className={className}
    role="img"
    aria-label="Black Hindustan Contessa classic sedan with a blue parking sign"
  >
    <defs>
      <linearGradient id="contessa-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#303744" />
        <stop offset="0.42" stopColor="#101722" />
        <stop offset="1" stopColor="#03070d" />
      </linearGradient>
      <linearGradient id="contessa-glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#a9c5dc" />
        <stop offset="1" stopColor="#26384c" />
      </linearGradient>
      <linearGradient id="contessa-chrome" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#64748b" />
        <stop offset="0.5" stopColor="#f8fafc" />
        <stop offset="1" stopColor="#64748b" />
      </linearGradient>
      <filter id="contessa-shadow" x="-20%" y="-50%" width="140%" height="220%">
        <feGaussianBlur stdDeviation="10" />
      </filter>
    </defs>

    {/* Soft city backdrop */}
    <circle cx="690" cy="175" r="145" fill="#dbeafe" opacity=".62" />
    <g fill="#d7e5f7">
      <path d="M25 330V210h58v120zM94 330V154h72v176zM180 330V226h55v104zM740 330V190h62v140zM812 330V238h48v92z" />
    </g>
    <g fill="#b9d0ee" opacity=".7">
      <path d="M110 178h40v6h-40zM110 204h40v6h-40zM756 214h30v6h-30zM756 242h30v6h-30z" />
    </g>

    {/* Parking pin */}
    <path d="M650 34c0-49 39-88 88-88s88 39 88 88c0 68-88 160-88 160S650 102 650 34z" fill="#0755e9" />
    <circle cx="738" cy="34" r="45" fill="#fff" />
    <text x="738" y="52" textAnchor="middle" fontSize="57" fontWeight="800" fill="#0755e9" fontFamily="Arial, sans-serif">P</text>

    {/* Ground and soft shadow */}
    <path d="M0 330h900v110H0z" fill="#edf4ff" />
    <path d="M35 330h830" stroke="#c7d9f2" strokeWidth="4" strokeDasharray="18 16" />
    <ellipse cx="420" cy="352" rx="335" ry="26" fill="#334155" opacity=".22" filter="url(#contessa-shadow)" />

    <style>{`@keyframes contessa-drive { 0%, 8% { transform: translateX(-235px); } 43%, 82% { transform: translateX(0); } 100% { transform: translateX(-235px); } } .contessa-drive { animation: contessa-drive 11s ease-in-out infinite; } @media (prefers-reduced-motion: reduce) { .contessa-drive { animation: none; } }`}</style>

    {/* Classic, squared-off Contessa saloon drives into its bay */}
    <g className="contessa-drive">
    <g transform="translate(58 92)">
      {/* Main body */}
      <path d="M42 196l18-56q8-20 30-25l70-10 43-61q13-18 38-18h164q26 0 43 19l48 60 73 10q26 4 35 27l17 54v39H28v-19q0-13 14-20z"
        fill="url(#contessa-body)" stroke="#080d15" strokeWidth="7" strokeLinejoin="round" />
      {/* Flat roof and squared windows */}
      <path d="M180 104l37-53q9-12 25-12h161q16 0 27 13l43 52z"
        fill="url(#contessa-glass)" stroke="#080d15" strokeWidth="7" strokeLinejoin="round" />
      <path d="M300 42v62M432 48l17 56" stroke="#101722" strokeWidth="7" />
      <path d="M188 103h290" stroke="#d5e2ee" strokeWidth="3" opacity=".65" />
      {/* Window reflections */}
      <path d="M220 55l-27 42M248 52l-31 48M392 53l-28 47" stroke="#fff" strokeWidth="4" opacity=".2" />
      {/* Doors and chrome trim */}
      <path d="M300 105v115M430 105v115" stroke="#687386" strokeWidth="3" />
      <path d="M38 184h690M54 207h665" stroke="url(#contessa-chrome)" strokeWidth="4" />
      <rect x="324" y="119" width="22" height="5" rx="2" fill="#cbd5e1" />
      <rect x="451" y="119" width="22" height="5" rx="2" fill="#cbd5e1" />
      <rect x="80" y="137" width="10" height="22" rx="3" fill="#f8fafc" />
      <rect x="685" y="137" width="10" height="22" rx="3" fill="#f8fafc" />
      {/* Front grille and bumper */}
      <path d="M48 166h72v26H48z" fill="#0b111b" stroke="#9ca3af" strokeWidth="3" />
      {[0,1,2,3,4,5,6,7].map(i => <path key={i} d={`M${57+i*8} 169v20`} stroke="#8793a5" strokeWidth="2" />)}
      <rect x="28" y="196" width="702" height="12" rx="4" fill="url(#contessa-chrome)" />
      {/* Wheels */}
      {[166, 570].map((x) => (
        <g key={x}>
          <circle cx={x} cy="213" r="43" fill="#05080e" stroke="#475569" strokeWidth="7" />
          <circle cx={x} cy="213" r="27" fill="#aeb8c7" stroke="#e2e8f0" strokeWidth="4" />
          <circle cx={x} cy="213" r="10" fill="#475569" />
          {[0,60,120,180,240,300].map(a => <path key={a} d="M166 186v54" stroke="#64748b" strokeWidth="4" transform={`translate(${x-166} 0) rotate(${a} 166 213)`} />)}
        </g>
      ))}
      {/* Rear quarter and registration plate */}
      <rect x="365" y="171" width="88" height="19" rx="3" fill="#dbeafe" />
      <text x="409" y="185" textAnchor="middle" fontSize="12" fontWeight="700" fill="#172033">CONTESSA</text>
      <path d="M44 153h58M674 153h38" stroke="#f8fafc" strokeWidth="5" strokeLinecap="round" />
    </g>
    </g>
  </svg>
);
