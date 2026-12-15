import type { CSSProperties } from "react";
import type { Look } from "@/lib/client/look";

/**
 * The colour tokens of each look as inline CSS variables. Previews and the
 * product tour set these on their own box, so they always show the look they
 * name whatever look the page around them is in.
 */
export const LOOK_VARS: Record<Look, CSSProperties> = {
  royal: {
    "--bg": "#f7eedf",
    "--bg-deep": "#3f0a14",
    "--bg-deeper": "#2a0610",
    "--surface": "#fffaf1",
    "--surface-2": "#fbf2e2",
    "--ink": "#3a0c12",
    "--ink-soft": "#74514a",
    "--ink-faint": "#a78b80",
    "--primary": "#7a1325",
    "--primary-2": "#9b1b33",
    "--primary-ink": "#fcebd0",
    "--gold": "#a67a2e",
    "--gold-deep": "#7e5a1d",
    "--gold-light": "#e3c07a",
    "--gold-pale": "#f3e2b8",
    "--accent": "#1f5e4a",
    "--petal": "#b3263e",
    "--line": "color-mix(in oklab, #a67a2e 38%, transparent)",
    "--line-soft": "color-mix(in oklab, #a67a2e 20%, transparent)",
    "--foil": "linear-gradient(105deg, #7e5a1d 0%, #c99a45 18%, #f6e3a9 32%, #b8873a 48%, #ecd08a 64%, #8a6420 82%, #d8b267 100%)",
  } as CSSProperties,
  blossom: {
    "--bg": "#fbf3f0",
    "--bg-deep": "#7c6177",
    "--bg-deeper": "#5d4659",
    "--surface": "#fffdfb",
    "--surface-2": "#fdf5f2",
    "--ink": "#4a3644",
    "--ink-soft": "#85707e",
    "--ink-faint": "#b4a3ad",
    "--primary": "#a8566f",
    "--primary-2": "#c47b91",
    "--primary-ink": "#fff6f4",
    "--gold": "#b48f57",
    "--gold-deep": "#8d6b38",
    "--gold-light": "#e8d2a6",
    "--gold-pale": "#f7ece0",
    "--accent": "#7f9b86",
    "--petal": "#e7a8b6",
    "--line": "color-mix(in oklab, #b48f57 34%, transparent)",
    "--line-soft": "color-mix(in oklab, #b48f57 16%, transparent)",
    "--foil": "linear-gradient(105deg, #9c7740 0%, #c8a468 22%, #f4e4c0 38%, #c09658 55%, #ead5a8 72%, #a8834b 100%)",
  } as CSSProperties,
};

/** Backdrops drawn without the page-level .jaali/.paper rules (which follow the page's look). */
export const LOOK_BACKDROP: Record<Look, { deep: string; paper: string }> = {
  royal: {
    deep: "radial-gradient(90% 70% at 50% 0%, #9b1b33, #3f0a14 78%)",
    paper: "radial-gradient(120% 55% at 50% 0%, rgba(227,192,122,.32), transparent 70%), #f7eedf",
  },
  blossom: {
    deep: "radial-gradient(70% 60% at 15% 10%, rgba(231,168,182,.6), transparent 70%), radial-gradient(60% 55% at 90% 20%, rgba(141,166,196,.5), transparent 70%), radial-gradient(80% 70% at 50% 110%, rgba(127,155,134,.45), transparent 70%), #7c6177",
    paper: "radial-gradient(60% 40% at 0% 0%, rgba(231,168,182,.3), transparent 70%), radial-gradient(55% 40% at 100% 8%, rgba(141,166,196,.24), transparent 70%), radial-gradient(70% 45% at 50% 100%, rgba(127,155,134,.18), transparent 70%), #fbf3f0",
  },
};

export const LOOK_INFO: Record<Look, { name: string; note: string }> = {
  royal: { name: "Royal", note: "Maroon, antique gold and marigolds" },
  blossom: { name: "Blossom", note: "Soft watercolour roses and blush" },
};
