/**
 * Packs and prices: the single source of truth for the website and the server
 * (the server recomputes every amount; the client never sends a price).
 * Prices include GST. Owner-confirmed 2026-11-29.
 *
 * listPricePaise is the regular price after the launch period; the UI shows it
 * struck through next to the launch price, labelled "Launch offer". Keep it a
 * price we genuinely intend to charge (Consumer Protection guidelines on
 * reference prices).
 */
export type PackId = "shagun" | "utsav" | "shahi";

export type Pack = {
  id: PackId;
  name: string;
  tagline: string;
  pricePaise: number;
  listPricePaise: number;
  guests: number;
  /** null = unlimited */
  photos: number | null;
  /** functions (haldi, sangeet...) the pack covers; null = unlimited */
  functions: number | null;
  highlights: string[];
  featured?: boolean;
};

export const PACKS: Pack[] = [
  {
    id: "shagun",
    name: "Rasm",
    tagline: "For an intimate celebration",
    pricePaise: 999900,
    listPricePaise: 1699900,
    guests: 150,
    photos: 200,
    functions: 3,
    highlights: [
      "Up to 150 guests and 3 functions",
      "In-app camera - photos go straight to the gallery",
      "Live gallery for every function, up to 200 photos",
      "Itinerary, venues with maps, menu cards",
      "Download any photo in full quality",
    ],
  },
  {
    id: "utsav",
    name: "Utsav",
    tagline: "The full celebration",
    pricePaise: 1499900,
    listPricePaise: 2499900,
    guests: 400,
    photos: 500,
    functions: null,
    featured: true,
    highlights: [
      "Up to 400 guests, 500 photos, every function",
      "Everything in Rasm",
      "Our story - your couple photos, beautifully animated",
      "Shagun by UPI with a wishlist of your dreams",
      "Invite reading - your itinerary fills itself in",
      "Download a whole function in one tap",
    ],
  },
  {
    id: "shahi",
    name: "Shahi",
    tagline: "A royal, many-day affair",
    pricePaise: 1899900,
    listPricePaise: 3000000,
    guests: 800,
    photos: null,
    functions: null,
    highlights: [
      "Up to 800 guests, unlimited photos, every function",
      "Everything in Utsav",
      "Chat - an admins group, announcements to everyone, family groups",
      "Your photographer uploads straight into the galleries",
      "Priority support on your wedding days",
    ],
  },
];

export const EXTRA_GUESTS_BLOCK = 100;
export const EXTRA_GUESTS_PRICE_PAISE = 149900;
export const EXTRA_PHOTOS_BLOCK = 250;
export const EXTRA_PHOTOS_PRICE_PAISE = 299900;

export const packById = (id: string | null | undefined) => PACKS.find((p) => p.id === id) ?? null;
export const packRank = (id: string | null | undefined) => (id ? PACKS.findIndex((p) => p.id === id) : -1);

/** Photo allowance for a pack plus purchased blocks (null = unlimited). */
export const photoCap = (pack: Pack, blocks: number) => (pack.photos === null ? null : pack.photos + blocks * EXTRA_PHOTOS_BLOCK);

export function rupees(paise: number) {
  return "₹" + Math.round(paise / 100).toLocaleString("en-IN");
}
