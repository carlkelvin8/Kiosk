/** Stock photos shipped with the app (public/styles, same set as the kiosk). An uploaded image always wins. */
const BUNDLED = new Set(["textured-crop", "side-part", "taper-fade", "pompadour", "buzz-cut", "undercut", "layered-bob", "curtain-bangs", "long-layers", "pixie-cut", "shag", "wolf-cut", "mullet", "curly-top", "bowl-cut", "slick-back", "messy-waves", "shaved-sides"]);
export const styleThumb = (s: { slug: string; thumbnailUrl: string | null }): string | null =>
  s.thumbnailUrl ?? (BUNDLED.has(s.slug) ? `${import.meta.env.BASE_URL}styles/${s.slug}.jpg` : null);
