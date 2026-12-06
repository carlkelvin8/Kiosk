export type Category = "MEN" | "WOMEN" | "UNISEX";
export interface HairStyle { id: string; slug?: string; name: string; category: Category; thumbnailUrl?: string | null; sortOrder?: number }
export interface HairColor { id: string; name: string; hex: string }

export const HAIR_COLORS: HairColor[] = [
  { id: "natural-black", name: "Natural black", hex: "#1B1512" },
  { id: "dark-brown", name: "Dark brown", hex: "#4A2F20" },
  { id: "chestnut", name: "Chestnut", hex: "#8A4B2A" },
  { id: "ash-blonde", name: "Ash blonde", hex: "#C9B28A" },
  { id: "burgundy", name: "Burgundy", hex: "#8E2A4D" },
  { id: "silver", name: "Silver", hex: "#B8BCC8" },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const mk = (category: Category, names: string[]): HairStyle[] =>
  names.map((name, i) => ({ id: slug(name), name, category, sortOrder: i }));

/** Seed/offline catalog. The real catalog comes from GET /api/catalog (Phase 3). */
export const SEED_STYLES: HairStyle[] = [
  ...mk("MEN", ["Textured crop", "Side part", "Taper fade", "Pompadour", "Buzz cut", "Undercut"]),
  ...mk("WOMEN", ["Layered bob", "Curtain bangs", "Long layers", "Pixie cut", "Shag", "Wolf cut"]),
  ...mk("UNISEX", ["Mullet", "Curly top", "Bowl cut", "Slick back", "Messy waves", "Shaved sides"]),
];

export interface CatalogSource { load(): Promise<HairStyle[]>; settings?: () => import("./api/client").KioskSettings | null }
export const seedCatalog: CatalogSource = { load: async () => SEED_STYLES };
