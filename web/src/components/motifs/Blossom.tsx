/**
 * Blossom look: watercolour roses (blush and dusty blue), eucalyptus and gold
 * sprigs, drawn in code. Soft radial fills plus a slight blur give the painted
 * edge; the corner sprays sway gently (see .sway in globals.css).
 */
import { useId } from "react";

type P = { className?: string; style?: React.CSSProperties };

/** One rose: rings of petals around a curled heart. */
function Rose({ x, y, r, tone, id }: { x: number; y: number; r: number; tone: "blush" | "blue" | "cream"; id: string }) {
  const fill = `url(#${id}-${tone})`;
  const petals = 9;
  return (
    <g transform={`translate(${x} ${y})`}>
      {[1, 0.74, 0.5].map((k, ring) =>
        Array.from({ length: petals - ring * 2 }, (_, i) => {
          const a = (360 / (petals - ring * 2)) * i + ring * 17;
          return (
            <ellipse
              key={`${ring}-${i}`}
              cx={0}
              cy={-r * 0.45 * k}
              rx={r * 0.42 * k}
              ry={r * 0.55 * k}
              fill={fill}
              opacity={0.55 + ring * 0.15}
              transform={`rotate(${a})`}
            />
          );
        }),
      )}
      <path
        d={`M${-r * 0.22} 0 a${r * 0.22} ${r * 0.22} 0 1 1 ${r * 0.3} ${r * 0.12} a${r * 0.12} ${r * 0.12} 0 1 0 ${-r * 0.1} ${-r * 0.16}`}
        fill="none"
        stroke={tone === "blue" ? "#3d5579" : tone === "cream" ? "#c9a37a" : "#a8566f"}
        strokeWidth={r * 0.06}
        strokeLinecap="round"
        opacity={0.7}
      />
    </g>
  );
}

function Leaf({ x, y, len, angle, tone, id }: { x: number; y: number; len: number; angle: number; tone: "sage" | "eucalyptus"; id: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d={`M0 0 C ${len * 0.35} ${-len * 0.22}, ${len * 0.75} ${-len * 0.18}, ${len} 0 C ${len * 0.75} ${len * 0.18}, ${len * 0.35} ${len * 0.22}, 0 0 Z`} fill={`url(#${id}-${tone})`} opacity={0.85} />
      <path d={`M0 0 L${len * 0.92} 0`} stroke="#6e8a74" strokeWidth={0.8} opacity={0.45} />
    </g>
  );
}

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={`${id}-blush`} cx="50%" cy="60%" r="65%">
        <stop offset="0%" stopColor="#fbe3e6" />
        <stop offset="55%" stopColor="#f0b9c3" />
        <stop offset="100%" stopColor="#d98a9d" />
      </radialGradient>
      <radialGradient id={`${id}-blue`} cx="50%" cy="60%" r="65%">
        <stop offset="0%" stopColor="#c9d6ea" />
        <stop offset="55%" stopColor="#7d96bd" />
        <stop offset="100%" stopColor="#3f5a85" />
      </radialGradient>
      <radialGradient id={`${id}-cream`} cx="50%" cy="60%" r="65%">
        <stop offset="0%" stopColor="#fffaf2" />
        <stop offset="60%" stopColor="#f6e4cf" />
        <stop offset="100%" stopColor="#e3c3a2" />
      </radialGradient>
      <linearGradient id={`${id}-sage`} x1="0" x2="1">
        <stop offset="0%" stopColor="#a9bfa9" />
        <stop offset="100%" stopColor="#6f8f78" />
      </linearGradient>
      <linearGradient id={`${id}-eucalyptus`} x1="0" x2="1">
        <stop offset="0%" stopColor="#c3d0c6" />
        <stop offset="100%" stopColor="#8aa597" />
      </linearGradient>
      <filter id={`${id}-wash`} x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="0.6" />
      </filter>
    </defs>
  );
}

/** Gold twig with tiny leaves. */
function GoldSprig({ x, y, angle, len }: { x: number; y: number; angle: number; len: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} stroke="#c09658" fill="none" strokeLinecap="round" opacity={0.85}>
      <path d={`M0 0 Q ${len * 0.5} ${-len * 0.08} ${len} 0`} strokeWidth={1.3} />
      {[0.25, 0.45, 0.65, 0.85].map((t, i) => (
        <path key={t} d={`M${len * t} ${-len * 0.03} q ${len * 0.06} ${i % 2 ? 10 : -10} ${len * 0.12} ${i % 2 ? 12 : -12}`} strokeWidth={1} />
      ))}
    </g>
  );
}

/** A corner spray of roses and leaves (bottom-left by default; flip with CSS scale). */
export function FloralCorner({ className = "", style, flip = false }: P & { flip?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 220 220" className={className} style={style} aria-hidden="true">
      <Defs id={id} />
      <g transform={flip ? "translate(220 0) scale(-1 1)" : undefined}>
      <g filter={`url(#${id}-wash)`}>
        <Leaf id={id} x={30} y={200} len={95} angle={-70} tone="sage" />
        <Leaf id={id} x={40} y={190} len={80} angle={-38} tone="eucalyptus" />
        <Leaf id={id} x={70} y={205} len={90} angle={-8} tone="sage" />
        <Leaf id={id} x={20} y={160} len={60} angle={-100} tone="eucalyptus" />
        <Leaf id={id} x={110} y={200} len={70} angle={10} tone="eucalyptus" />
        <Rose id={id} x={58} y={168} r={40} tone="blue" />
        <Rose id={id} x={108} y={186} r={30} tone="blush" />
        <Rose id={id} x={28} y={122} r={26} tone="blush" />
        <Rose id={id} x={148} y={204} r={18} tone="cream" />
      </g>
      <GoldSprig x={10} y={110} angle={-65} len={80} />
      <GoldSprig x={150} y={212} angle={-15} len={60} />
      </g>
    </svg>
  );
}

/** A garland across the top (replaces the marigold toran in the Blossom look). */
export function FloralSwag({ className = "", style }: P) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 390 90" preserveAspectRatio="xMidYMin slice" className={className} style={style} aria-hidden="true">
      <Defs id={id} />
      <g filter={`url(#${id}-wash)`}>
        <Leaf id={id} x={-10} y={20} len={70} angle={20} tone="eucalyptus" />
        <Leaf id={id} x={40} y={10} len={60} angle={30} tone="sage" />
        <Leaf id={id} x={400} y={20} len={70} angle={160} tone="eucalyptus" />
        <Leaf id={id} x={350} y={8} len={60} angle={150} tone="sage" />
        <Rose id={id} x={18} y={14} r={30} tone="blush" />
        <Rose id={id} x={62} y={6} r={20} tone="blue" />
        <Rose id={id} x={372} y={14} r={30} tone="blue" />
        <Rose id={id} x={330} y={4} r={20} tone="blush" />
        <Rose id={id} x={98} y={2} r={12} tone="cream" />
        <Rose id={id} x={294} y={0} r={12} tone="cream" />
      </g>
      <GoldSprig x={110} y={10} angle={8} len={60} />
      <GoldSprig x={280} y={12} angle={172} len={60} />
    </svg>
  );
}

/** A small bouquet for centre pieces (cards, empty states). */
export function Bouquet({ className = "", style }: P) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 160 100" className={className} style={style} aria-hidden="true">
      <Defs id={id} />
      <g filter={`url(#${id}-wash)`}>
        <Leaf id={id} x={80} y={60} len={60} angle={200} tone="sage" />
        <Leaf id={id} x={80} y={60} len={60} angle={-20} tone="eucalyptus" />
        <Leaf id={id} x={80} y={62} len={45} angle={150} tone="eucalyptus" />
        <Leaf id={id} x={80} y={62} len={45} angle={30} tone="sage" />
        <Rose id={id} x={80} y={52} r={24} tone="blue" />
        <Rose id={id} x={52} y={60} r={17} tone="blush" />
        <Rose id={id} x={108} y={60} r={17} tone="blush" />
        <Rose id={id} x={80} y={30} r={11} tone="cream" />
      </g>
    </svg>
  );
}
