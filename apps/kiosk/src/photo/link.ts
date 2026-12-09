import { HAIR_COLORS, type HairColor } from "../colors";
import type { Lang } from "../i18n";

/** Only photos from our own storage are ever shown, so the page cannot be used to dress up someone else's picture. */
const SIGNED = "/storage/v1/object/sign/";

/**
 * The address inside the QR code: our branded page, with everything it needs after the "#"
 * (that part stays on the phone and is never sent to the web server).
 * Anything that is not a signed link to our storage (demo mode) is returned unchanged.
 */
export function photoLink(shareUrl: string, storage: string | undefined, appUrl: string, info: { style: string; colorId: string; lang: Lang }): string {
  if (!storage) return shareUrl;
  const u = new URL(shareUrl);
  if (u.origin !== new URL(storage).origin || !u.pathname.startsWith(SIGNED)) return shareUrl;
  const data = new URLSearchParams({ p: (u.pathname + u.search).slice(SIGNED.length), s: info.style, c: info.colorId, l: info.lang });
  return new URL(`photo.html#${data}`, appUrl).href;
}

export interface PhotoInfo { image: string; style: string; color: HairColor | null; lang: Lang; expires: Date | null }

export function readPhotoLink(hash: string, storage: string | undefined): PhotoInfo | null {
  const data = new URLSearchParams(hash.replace(/^#/, ""));
  const path = data.get("p");
  if (!path || !storage) return null;
  const image = new URL(storage);
  const url = new URL(SIGNED + path, image);
  if (url.origin !== image.origin || !url.pathname.startsWith(SIGNED)) return null;
  let expires: Date | null = null;
  try {
    const body = url.searchParams.get("token")!.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const exp = (JSON.parse(atob(body)) as { exp?: number }).exp;
    if (exp) expires = new Date(exp * 1000);
  } catch { /* no readable expiry: the page just leaves the time out */ }
  return {
    image: url.href, expires,
    style: (data.get("s") ?? "").slice(0, 60),
    color: HAIR_COLORS.find((c) => c.id === data.get("c")) ?? null,
    lang: data.get("l") === "fil" ? "fil" : "en",
  };
}
