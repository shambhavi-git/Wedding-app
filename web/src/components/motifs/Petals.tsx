/**
 * A light shower of falling petals. Positions and timings are fixed
 * (not random) so server and client render identically. 14 petals only,
 * GPU-friendly transforms, hidden when the phone prefers reduced motion.
 */
const PETALS = [
  { left: 6, delay: 0.0, dur: 6.5, size: 12, drift: 30, spin: 280 },
  { left: 14, delay: 1.4, dur: 7.2, size: 9, drift: -20, spin: 340 },
  { left: 22, delay: 0.6, dur: 6.0, size: 11, drift: 40, spin: 220 },
  { left: 31, delay: 2.2, dur: 7.8, size: 8, drift: -30, spin: 300 },
  { left: 39, delay: 0.3, dur: 6.8, size: 13, drift: 25, spin: 260 },
  { left: 47, delay: 1.8, dur: 7.0, size: 10, drift: -35, spin: 320 },
  { left: 55, delay: 0.9, dur: 6.2, size: 9, drift: 30, spin: 240 },
  { left: 63, delay: 2.6, dur: 7.6, size: 12, drift: -25, spin: 300 },
  { left: 71, delay: 0.2, dur: 6.6, size: 8, drift: 35, spin: 280 },
  { left: 78, delay: 1.2, dur: 7.4, size: 11, drift: -40, spin: 260 },
  { left: 85, delay: 2.0, dur: 6.4, size: 10, drift: 20, spin: 330 },
  { left: 92, delay: 0.7, dur: 7.1, size: 12, drift: -30, spin: 250 },
  { left: 18, delay: 3.0, dur: 6.9, size: 9, drift: 15, spin: 290 },
  { left: 67, delay: 3.4, dur: 6.3, size: 10, drift: -15, spin: 310 },
];

export function Petals({ loop = false }: { loop?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {PETALS.map((p, i) => (
        <svg
          key={i}
          viewBox="0 0 20 20"
          width={p.size}
          height={p.size}
          className="petal"
          style={
            {
              left: `${p.left}%`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.dur}s`,
              animationIterationCount: loop ? "infinite" : 1,
              "--drift": `${p.drift}px`,
              "--spin": `${p.spin}deg`,
            } as React.CSSProperties
          }
        >
          <path d="M10 1 C16 5 17 12 10 19 C3 12 4 5 10 1 Z" fill="var(--petal)" opacity="0.85" />
          <path d="M10 3 V16" stroke="var(--gold-light)" strokeWidth="0.6" />
        </svg>
      ))}
    </div>
  );
}
