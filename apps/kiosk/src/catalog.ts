export type Category = "MEN" | "WOMEN" | "UNISEX";
export type HairLength = "short" | "medium" | "long";
export type HairTexture = "straight" | "wavy" | "curly" | "coily";
export const LENGTHS: HairLength[] = ["short", "medium", "long"];
export const TEXTURES: HairTexture[] = ["straight", "wavy", "curly", "coily"];
export interface HairStyle { id: string; slug?: string; name: string; category: Category; thumbnailUrl?: string | null; sortOrder?: number; length?: string | null; texture?: string | null }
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
const mk = (category: Category, rows: Array<[string, HairLength, HairTexture]>): HairStyle[] =>
  rows.map(([name, length, texture], i) => ({ id: slug(name), name, category, sortOrder: i, length, texture }));

/** Seed/offline catalog. The real catalog comes from GET /api/catalog (Phase 3). */
export const SEED_STYLES: HairStyle[] = [
  ...mk("MEN", [["Textured crop", "short", "wavy"], ["Side part", "short", "straight"], ["Taper fade", "short", "straight"], ["Pompadour", "short", "wavy"], ["Buzz cut", "short", "straight"], ["Undercut", "short", "straight"]]),
  ...mk("WOMEN", [["Layered bob", "medium", "straight"], ["Curtain bangs", "medium", "wavy"], ["Long layers", "long", "straight"], ["Pixie cut", "short", "straight"], ["Shag", "medium", "wavy"], ["Wolf cut", "medium", "wavy"]]),
  ...mk("UNISEX", [["Mullet", "medium", "straight"], ["Curly top", "short", "curly"], ["Bowl cut", "short", "straight"], ["Slick back", "short", "straight"], ["Messy waves", "medium", "wavy"], ["Shaved sides", "short", "coily"]]),
];

export interface CatalogSource { load(): Promise<HairStyle[]>; settings?: () => import("./api/client").KioskSettings | null }
export const seedCatalog: CatalogSource = { load: async () => SEED_STYLES };
