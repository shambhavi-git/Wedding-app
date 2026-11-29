/**
 * Original ornamental SVGs: jharokha arch, gold divider, corner flourish,
 * marigold garland. All use currentColor and are decorative (aria-hidden).
 */

/** Scalloped Rajput arch outline used to frame hero content and cards. */
export function ArchFrame({ className = "", animate = false }: { className?: string; animate?: boolean }) {
  // Multi-foil arch: straight sides, cusped (scalloped) top.
  const d =
    "M10 400 L10 150 C10 120 22 104 36 96 C34 78 46 64 62 62 C64 44 80 32 98 34 C108 16 128 6 150 6 C172 6 192 16 202 34 C220 32 236 44 238 62 C254 64 266 78 264 96 C278 104 290 120 290 150 L290 400";
  return (
    <svg viewBox="0 0 300 410" className={className} aria-hidden="true" fill="none" preserveAspectRatio="none">
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
        className={animate ? "draw-line" : undefined}
        style={animate ? ({ "--len": 1200 } as React.CSSProperties) : undefined}
      />
      <path
        d={d}
        transform="translate(9 9) scale(0.94 0.978)"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeDasharray="2 4"
        vectorEffect="non-scaling-stroke"
        opacity="0.7"
      />
    </svg>
  );
}

/** Gold line with a lotus at the centre. */
export function LotusDivider({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 24" className={className} aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="1">
        <path d="M0 12 H92" />
        <path d="M148 12 H240" />
        <circle cx="86" cy="12" r="1.6" fill="currentColor" />
        <circle cx="154" cy="12" r="1.6" fill="currentColor" />
        {/* lotus */}
        <path d="M120 3 C126 9 126 15 120 21 C114 15 114 9 120 3 Z" fill="currentColor" fillOpacity="0.15" />
        <path d="M120 21 C112 20 104 16 100 10 C108 10 115 14 120 21 Z" />
        <path d="M120 21 C128 20 136 16 140 10 C132 10 125 14 120 21 Z" />
        <path d="M108 21 H132" />
      </g>
    </svg>
  );
}

/** Corner flourish (paisley + vine); rotate/flip for the other corners. */
export function CornerFlourish({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="1">
        <path d="M4 4 H40 M4 4 V40" />
        <path d="M10 10 C30 10 40 20 40 34" />
        <path d="M10 10 C10 30 20 40 34 40" />
        {/* paisley */}
        <path d="M22 22 C32 14 44 22 38 32 C34 38 26 36 26 30 C26 26 30 25 32 27" />
        <circle cx="4" cy="4" r="2.4" fill="currentColor" />
        <circle cx="46" cy="4" r="1.4" fill="currentColor" />
        <circle cx="4" cy="46" r="1.4" fill="currentColor" />
      </g>
    </svg>
  );
}

/** Hanging marigold garland (toran) across the top of a screen. */
export function MarigoldToran({ className = "" }: { className?: string }) {
  const flowers = Array.from({ length: 13 }, (_, i) => i);
  return (
    // Uniform scaling (default preserveAspectRatio) keeps flowers round; give the
    // element the same 13:2 aspect ratio as the viewBox so nothing is cropped.
    <svg viewBox="0 0 390 60" className={className} aria-hidden="true">
      <path d="M0 6 Q 195 46 390 6" stroke="var(--gold)" strokeWidth="1.2" fill="none" />
      {flowers.map((i) => {
        const t = i / 12;
        const x = t * 390;
        // Point on the quadratic curve M0,6 Q195,46 390,6: y = 6 + 2*(46-6)*t*(1-t).
        const y = 6 + 80 * t * (1 - t);
        const hang = i % 2 === 0 ? 16 : 10;
        return (
          <g key={i}>
            <line x1={x} y1={y} x2={x} y2={y + hang} stroke="var(--gold)" strokeWidth="0.8" />
            {/* layered marigold: outer petals, inner petals, centre */}
            <circle cx={x} cy={y + hang + 5} r="5.2" fill="var(--petal)" opacity="0.75" />
            <circle cx={x} cy={y + hang + 5} r="3.6" fill="var(--petal)" />
            <circle cx={x} cy={y + hang + 5} r="1.6" fill="var(--gold-light)" />
          </g>
        );
      })}
    </svg>
  );
}
