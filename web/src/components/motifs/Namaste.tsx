/**
 * Folded hands (namaste) with a gentle bow and a soft glow behind them.
 * Original drawing; uses currentColor. Motion stops for reduced-motion users.
 */
export function Namaste({ className = "h-16 w-16", animate = true }: { className?: string; animate?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none">
      <defs>
        <radialGradient id="namaste-glow" cx="50%" cy="42%" r="50%">
          <stop offset="0%" stopColor="#ffd98a" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="28" r="27" fill="url(#namaste-glow)" className={animate ? "glow" : undefined} />
      <g className={animate ? "namaste-bow" : undefined} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {/* left palm */}
        <path d="M31 9c-1.6 0-2.8 1.3-3 3l-2.2 15.5c-.4 2.6-1.9 4.7-3.9 6.4l-5.3 4.6c-1.5 1.3-2.2 3.2-1.9 5.1l.5 3.4 9.6 7.6 6.2-4.9V9Z" fill="currentColor" fillOpacity="0.12" />
        {/* right palm */}
        <path d="M33 9c1.6 0 2.8 1.3 3 3l2.2 15.5c.4 2.6 1.9 4.7 3.9 6.4l5.3 4.6c1.5 1.3 2.2 3.2 1.9 5.1l-.5 3.4-9.6 7.6-6.2-4.9V9Z" fill="currentColor" fillOpacity="0.12" />
        {/* thumbs */}
        <path d="M27.6 28.5c-1.8 1.6-2.4 4-1.6 6.2" />
        <path d="M36.4 28.5c1.8 1.6 2.4 4 1.6 6.2" />
        {/* cuffs / wrists */}
        <path d="M15.6 49.5 23 55.4M48.4 49.5 41 55.4" />
        <path d="M14.8 52.6l6.4 5.1M49.2 52.6l-6.4 5.1" strokeOpacity="0.6" />
      </g>
      {/* small rays */}
      <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.55" className={animate ? "glow" : undefined}>
        <path d="M32 2.5v3M20 6l1.6 2.6M44 6l-1.6 2.6M12.5 14l2.6 1.4M51.5 14l-2.6 1.4" />
      </g>
    </svg>
  );
}
