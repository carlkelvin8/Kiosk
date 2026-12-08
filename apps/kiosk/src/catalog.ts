export type Category = "MEN" | "WOMEN" | "UNISEX";
export type HairLength = "short" | "medium" | "long";
export type HairTexture = "straight" | "wavy" | "curly" | "coily";
/** Who the customer is browsing for. Unisex styles show under both. Never logged or sent anywhere. */
export type Audience = "all" | "MEN" | "WOMEN";
export const forAudience = (s: { category: Category }, a: Audience) => a === "all" || s.category === a || s.category === "UNISEX";
export const LENGTHS: HairLength[] = ["short", "medium", "long"];
export const TEXTURES: HairTexture[] = ["straight", "wavy", "curly", "coily"];
export interface HairStyle { id: string; slug?: string; name: string; category: Category; thumbnailUrl?: string | null; sortOrder?: number; length?: string | null; texture?: string | null }
export { HAIR_COLORS, COLOR_GROUPS, DEFAULT_COLOR_ID, colorById, colorLabel, type HairColor, type ColorGroup } from "./colors";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const mk = (category: Category, rows: Array<[string, HairLength, HairTexture]>): HairStyle[] =>
  rows.map(([name, length, texture], i) => ({ id: slug(name), name, category, sortOrder: i, length, texture }));

/** Seed/offline catalog. The real catalog comes from GET /api/catalog (Phase 3). */
export const SEED_STYLES: HairStyle[] = [
  ...mk("MEN", [["Textured crop", "short", "wavy"], ["Side part", "short", "straight"], ["Taper fade", "short", "straight"], ["Pompadour", "short", "wavy"], ["Buzz cut", "short", "straight"], ["Undercut", "short", "straight"], ["Crew cut", "short", "straight"], ["French crop", "short", "straight"], ["Quiff", "short", "wavy"], ["Faux hawk", "short", "straight"], ["Comb over", "short", "straight"], ["Two block", "short", "straight"], ["Middle part", "medium", "straight"], ["Curly fringe", "short", "curly"], ["Man bun", "long", "wavy"], ["Mid fade", "short", "straight"], ["Caesar cut", "short", "straight"], ["High and tight", "short", "straight"], ["Spiky hair", "short", "straight"], ["Long flow", "long", "wavy"], ["Dreadlocks", "long", "coily"]]),
  ...mk("WOMEN", [["Layered bob", "medium", "straight"], ["Curtain bangs", "medium", "wavy"], ["Long layers", "long", "straight"], ["Pixie cut", "short", "straight"], ["Shag", "medium", "wavy"], ["Wolf cut", "medium", "wavy"], ["Butterfly cut", "long", "wavy"], ["Long bob", "medium", "straight"], ["Beach waves", "long", "wavy"], ["Hime cut", "long", "straight"], ["Blunt bob", "short", "straight"], ["Wispy bangs", "medium", "straight"], ["Face-framing layers", "long", "straight"], ["C-curl", "medium", "wavy"], ["Curly shag", "medium", "curly"], ["French bob", "short", "straight"], ["Box braids", "long", "coily"], ["High ponytail", "long", "straight"], ["Messy bun", "long", "wavy"], ["Long curls", "long", "curly"], ["Sleek straight", "long", "straight"]]),
  ...mk("UNISEX", [["Mullet", "medium", "straight"], ["Curly top", "short", "curly"], ["Bowl cut", "short", "straight"], ["Slick back", "short", "straight"], ["Messy waves", "medium", "wavy"], ["Shaved sides", "short", "coily"]]),
];

/** Photos shipped with the kiosk (public/styles). An image uploaded by an admin always wins. */
const BUNDLED = new Set(["textured-crop", "side-part", "taper-fade", "pompadour", "buzz-cut", "undercut", "layered-bob", "curtain-bangs", "long-layers", "pixie-cut", "shag", "wolf-cut", "mullet", "curly-top", "bowl-cut", "slick-back", "messy-waves", "shaved-sides", "crew-cut", "french-crop", "quiff", "faux-hawk", "comb-over", "two-block", "middle-part", "curly-fringe", "man-bun", "butterfly-cut", "long-bob", "beach-waves", "hime-cut", "blunt-bob", "wispy-bangs", "face-framing-layers", "c-curl", "curly-shag", "mid-fade", "caesar-cut", "high-and-tight", "spiky-hair", "long-flow", "dreadlocks", "french-bob", "box-braids", "high-ponytail", "messy-bun", "long-curls", "sleek-straight"]);
export const styleThumb = (s: { slug?: string; id: string; thumbnailUrl?: string | null }): string | null =>
  s.thumbnailUrl ?? (BUNDLED.has(s.slug ?? s.id) ? `${import.meta.env.BASE_URL}styles/${s.slug ?? s.id}.jpg` : null);

export interface CatalogSource { load(): Promise<HairStyle[]>; settings?: () => import("./api/client").KioskSettings | null }
export const seedCatalog: CatalogSource = { load: async () => SEED_STYLES };
