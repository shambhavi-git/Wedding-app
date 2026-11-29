/**
 * Product name lives in one place so renaming the brand is a one-line change.
 * "Jharokha" is a working name until the product owner decides.
 */
export const APP_NAME = "Jharokha";
export const APP_TAGLINE = "Your wedding, in one beautiful place";

export const THEMES = ["rajputana", "mehendi"] as const;
export type ThemeId = (typeof THEMES)[number];

export const THEME_LABELS: Record<ThemeId, string> = {
  rajputana: "Royal Rajputana",
  mehendi: "Pastel Mehendi",
};

/** Browser bar colour per theme (matches --primary in globals.css). */
export const THEME_COLOR: Record<ThemeId, string> = {
  rajputana: "#7a1325",
  mehendi: "#4f6e42",
};
