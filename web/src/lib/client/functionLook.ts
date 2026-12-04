/**
 * Each function gets its own colours and moving motif, from its name
 * (English or Hindi): Haldi is tangerine with turmeric splashes, Mehendi deep
 * green with a swinging marigold toran, Sangeet indigo with rising music notes,
 * and so on. Anything unknown keeps the wedding's own colours.
 */
export type Motif = "turmeric" | "marigold" | "notes" | "bubbles" | "flame" | "stars" | "rings" | "diya" | "petals";
export type FnLook = { key: string; from: string; to: string; glow: string; motif: Motif };

const LOOKS: { test: RegExp; look: FnLook }[] = [
  { test: /haldi|pithi|हल्दी|पीठी/i, look: { key: "haldi", from: "#f7a928", to: "#d9561a", glow: "#ffe08a", motif: "turmeric" } },
  { test: /mehe?n?di|mehndi|मेहंदी|मेंहदी/i, look: { key: "mehendi", from: "#1f6b45", to: "#0c3b2a", glow: "#f7b52b", motif: "marigold" } },
  { test: /sangeet|garba|dandiya|संगीत|गरबा/i, look: { key: "sangeet", from: "#4b2a8c", to: "#1c1240", glow: "#e7b6ff", motif: "notes" } },
  { test: /cocktail|after ?party|कॉकटेल/i, look: { key: "cocktail", from: "#1d3266", to: "#0a1230", glow: "#f3dc9a", motif: "bubbles" } },
  { test: /phera|wedding|vivah|shaadi|lagna|anand karaj|nikah|varmala|jaimala|फेरे|विवाह|शादी|निकाह|वरमाला/i, look: { key: "wedding", from: "#b3122e", to: "#4a0710", glow: "#ffcc66", motif: "flame" } },
  { test: /baraat|बारात/i, look: { key: "baraat", from: "#d4442a", to: "#7a1325", glow: "#ffd27a", motif: "petals" } },
  { test: /reception|रिसेप्शन/i, look: { key: "reception", from: "#25305e", to: "#120f2b", glow: "#f0d9a6", motif: "stars" } },
  { test: /engagement|ring|sagai|roka|सगाई|रोका/i, look: { key: "engagement", from: "#c76b7e", to: "#6b2238", glow: "#ffe1e8", motif: "rings" } },
  { test: /ganesh|puja|pooja|havan|गणेश|पूजा/i, look: { key: "puja", from: "#e8740c", to: "#8f2a07", glow: "#ffd98a", motif: "diya" } },
];

export function functionLook(name: string | null | undefined): FnLook | null {
  if (!name) return null;
  return LOOKS.find((l) => l.test.test(name))?.look ?? null;
}
