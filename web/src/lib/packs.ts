/**
 * Packs and prices: the single source of truth for both the website and the
 * server (the server recomputes every amount; the client never sends a price).
 * Prices include GST. PROVISIONAL until the owner confirms (docs/03-open-questions.md).
 * Ids match the database; display names avoid clashing with the "Shagun" section.
 */
export type PackId = "shagun" | "utsav" | "shahi";

export type Pack = {
  id: PackId;
  name: string;
  tagline: string;
  pricePaise: number;
  guests: number;
  highlights: string[];
  featured?: boolean;
};

export const PACKS: Pack[] = [
  {
    id: "shagun",
    name: "Rasm",
    tagline: "For an intimate celebration",
    pricePaise: 749900,
    guests: 150,
    highlights: ["Up to 150 guests", "Itinerary, venues and menu cards", "Live gallery per function", "In-app camera and downloads"],
  },
  {
    id: "utsav",
    name: "Utsav",
    tagline: "The full celebration",
    pricePaise: 1099900,
    guests: 400,
    featured: true,
    highlights: ["Up to 400 guests", "Everything in Rasm", "Shagun wishlist with UPI", "Invite reading: itinerary fills itself", "Download a whole function in one tap"],
  },
  {
    id: "shahi",
    name: "Shahi",
    tagline: "A royal, many-day affair",
    pricePaise: 1499900,
    guests: 800,
    highlights: ["Up to 800 guests", "Everything in Utsav", "Photographer uploads straight to the galleries", "Priority support on your wedding days"],
  },
];

export const EXTRA_GUESTS_BLOCK = 100;
export const EXTRA_GUESTS_PRICE_PAISE = 149900;

export const packById = (id: string | null | undefined) => PACKS.find((p) => p.id === id) ?? null;
export const packRank = (id: string | null | undefined) => (id ? PACKS.findIndex((p) => p.id === id) : -1);

export function rupees(paise: number) {
  return "₹" + Math.round(paise / 100).toLocaleString("en-IN");
}
