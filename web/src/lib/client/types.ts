export type Role = "owner" | "co_host" | "photographer" | "guest";
export type Permission = "setup" | "guests" | "photos" | "sections" | "shagun" | "billing";

export type Wedding = {
  id: string;
  title: string;
  /** The couple's look: royal ("rajputana") or soft ("blossom"). */
  theme: "rajputana" | "mehendi" | "blossom";
  couple_one: string | null;
  couple_two: string | null;
  city: string | null;
  starts_on: string | null;
  ends_on: string | null;
  status: "draft" | "active" | "archived";
  pack_id: "shagun" | "utsav" | "shahi" | null;
  guest_cap: number | null;
  co_host_cap: number;
  purge_after: string | null;
  guests_joined: number;
  photo_cap: number | null;
  photos_used: number;
  function_cap: number | null;
  welcome_note: string | null;
  family_line: string | null;
  /** The couple's hashtag, e.g. "#AshaKiVikram". */
  hashtag: string | null;
  /** A line of their own, e.g. "Two hearts, one forever". */
  tagline: string | null;
  /** Their designed initials (signed link), or null for the drawn monogram. */
  monogram_url: string | null;
};

export type Me = {
  role: Role;
  display_name: string;
  scope: "wedding" | "functions";
  admin_permissions: Permission[];
  status: string;
  /** The owner chose this guest as an admin; they confirm an email to accept. */
  admin_invited: boolean;
  /** Where this guest stays (Shahi rooms), set by admins. */
  stay_place: string | null;
  stay_room: string | null;
  stay_note: string | null;
};

export type Feature = {
  feature_id: string;
  kind: "section" | "tool";
  name: string;
  description: string;
  sort: number;
  included: boolean;
  enabled: boolean;
  live: boolean;
  cheapest_pack: "shagun" | "utsav" | "shahi" | null;
};

export type Fn = {
  id: string;
  name: string;
  starts_at: string | null;
  ends_at: string | null;
  venue_id: string | null;
  dress_code: string | null;
  visibility: "all" | "groups" | "link_only";
  sort: number;
  notes: string | null;
};

export type Venue = { id: string; name: string; address: string | null; map_url: string | null; notes: string | null };

export type MenuItem = { name: string; note?: string; tag?: "veg" | "nonveg" | "jain" | "vegan" | "sweet" | "drink" };
export type Menu = { id: string; function_id: string; meal: string; items: MenuItem[]; sort: number };

export type Goal = {
  id: string;
  title: string;
  description: string | null;
  icon: "gift" | "travel" | "home" | "car" | "ring" | "heart" | "study" | "pet" | "other";
  target_paise: number | null;
  suggested_paise: number[];
  sort: number;
};

export type Bundle = {
  wedding: Wedding;
  me: Me;
  features: Feature[];
  tools: string[];
  functions: Fn[];
  venues: Venue[];
  menus: Menu[];
  shagun: { upi_id: string; payee_name: string; note: string | null; show_progress: boolean } | null;
  goals: Goal[];
  shagunTotals: { goal_id: string | null; total_paise: number; givers: number }[];
  /** Our story: the couple's photos, in order (Utsav and Shahi). */
  couplePhotos: { id: string; url: string; width: number | null; height: number | null; sort: number }[];
  /** Our story: how many chapters guests can read. */
  storyChapters?: number;
  /** Unread blessings (main owner only). */
  blessingsUnread: number;
  fetchedAt: string;
};

export type Photo = {
  id: string;
  functionId: string;
  uploaderName: string;
  mine: boolean;
  status: string;
  hidden: boolean;
  takenAt: string | null;
  createdAt: string;
  width: number | null;
  height: number | null;
  thumbUrl: string | null;
  fullUrl: string | null;
};

export const isAdmin = (me: Me | null | undefined) => me?.role === "owner" || me?.role === "co_host";
export const can = (me: Me | null | undefined, p: Permission) =>
  me?.role === "owner" || (me?.role === "co_host" && me.admin_permissions.includes(p));
export const sectionLive = (b: Bundle | null | undefined, id: string) => Boolean(b?.features.find((f) => f.feature_id === id)?.live);

export type Member = {
  user_id: string;
  role: "owner" | "co_host" | "photographer" | "guest";
  display_name: string;
  phone: string | null;
  scope: string;
  status: "active" | "removed";
  admin_permissions: string[];
  joined_at: string;
  removed_at: string | null;
  photos: number;
  via_function: string | null;
  admin_invited: boolean;
  stay_place: string | null;
  stay_room: string | null;
  stay_note: string | null;
};
