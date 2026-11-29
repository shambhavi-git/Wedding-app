/**
 * Original mandala motif built from rotated petals. Uses currentColor,
 * so it recolours with the theme. Decorative: hidden from screen readers.
 */
export function Mandala({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  const outer = Array.from({ length: 16 }, (_, i) => i * 22.5);
  const inner = Array.from({ length: 12 }, (_, i) => i * 30);
  const dots = Array.from({ length: 32 }, (_, i) => i * 11.25);

  return (
    <svg viewBox="-100 -100 200 200" className={className} style={style} aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="0.8">
        <circle r="96" />
        <circle r="90" strokeDasharray="1.5 3" />
        {outer.map((a) => (
          <path
            key={`o${a}`}
            transform={`rotate(${a})`}
            d="M0 -86 C 14 -70 14 -54 0 -44 C -14 -54 -14 -70 0 -86 Z"
          />
        ))}
        {outer.map((a) => (
          <path key={`ol${a}`} transform={`rotate(${a + 11.25})`} d="M0 -80 L0 -60" />
        ))}
        <circle r="42" />
        {inner.map((a) => (
          <path
            key={`i${a}`}
            transform={`rotate(${a})`}
            d="M0 -40 C 9 -30 9 -22 0 -16 C -9 -22 -9 -30 0 -40 Z"
          />
        ))}
        <circle r="14" />
        <circle r="6" fill="currentColor" />
      </g>
      <g fill="currentColor">
        {dots.map((a) => (
          <circle key={`d${a}`} transform={`rotate(${a})`} cy="-93" r="1.1" />
        ))}
      </g>
    </svg>
  );
}
