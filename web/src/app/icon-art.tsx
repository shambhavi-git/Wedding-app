/** Shared app-icon artwork (maroon tile, gold arch, lotus). Used by icon routes. */
export function IconArt({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#7a1325",
      }}
    >
      <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 100 100" fill="none">
        <path
          d="M18 94 V48 C18 38 23 33 28 31 C28 24 33 20 39 20 C41 12 45 7 50 6 C55 7 59 12 61 20 C67 20 72 24 72 31 C77 33 82 38 82 48 V94"
          stroke="#e3c07a"
          strokeWidth="4"
        />
        <path d="M50 46 C58 54 58 64 50 72 C42 64 42 54 50 46 Z" fill="#e3c07a" />
        <path d="M50 72 C40 71 32 66 28 58 C38 58 46 63 50 72 Z" fill="#e3c07a" opacity="0.8" />
        <path d="M50 72 C60 71 68 66 72 58 C62 58 54 63 50 72 Z" fill="#e3c07a" opacity="0.8" />
        <path d="M30 80 H70" stroke="#e3c07a" strokeWidth="3" />
      </svg>
    </div>
  );
}
