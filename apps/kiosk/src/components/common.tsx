import type { ReactNode } from "react";
import { Header } from "@hairapp/ui";
import { useT } from "../i18n";

/** Header for steps 1-4 (screens 2-5), with i18n labels. */
export function StepHeader({ step, name }: { step: number; name: string }) {
  const t = useT();
  return <Header step={step} name={name} stepLabel={t.step(step, name)} brand={t.brand} toggleLabels={t.theme} />;
}

export function Headline({ a, b, size }: { a: string; b: string; size: number }) {
  return <h1 style={{ fontSize: `${size / 10}rem` }}>{a} <span className="accent">{b}</span></h1>;
}

/**
 * Portrait: the three parts just stack in order (top, main, bottom).
 * Landscape: top and bottom form the left column, main fills the right.
 */
export function Split({ top, main, bottom }: { top?: ReactNode; main: ReactNode; bottom?: ReactNode }) {
  return (
    <div className="k-split">
      <div className="k-top">{top}</div>
      <div className="k-main">{main}</div>
      <div className="k-bottom">{bottom}</div>
    </div>
  );
}

export function Screen({ children, name }: { children: ReactNode; name: string }) {
  return <section className="k-screen" data-screen={name}>{children}</section>;
}

const SHAPES: Record<string, string> = {
  short: "M26 58c-2-26 10-38 24-38s26 12 24 38c-5-16-13-22-24-22s-19 6-24 22z",
  long: "M24 62c-4-30 8-44 26-44s30 14 26 44v22H66V56c-4-12-10-16-16-16s-12 4-16 16v28H24z",
  bob: "M24 60c-3-28 8-42 26-42s29 14 26 42v14H66V52c-5-8-10-12-16-12s-11 4-16 12v22H24z",
  bangs: "M24 60c-3-28 8-42 26-42s29 14 26 42c-4-10-8-14-12-16-6 10-14 12-26 8-4 2-10 8-14 8z",
  curly: "M28 52a10 10 0 0 1 8-14 10 10 0 0 1 14-8 10 10 0 0 1 14 8 10 10 0 0 1 8 14c-6-10-14-14-22-14s-16 4-22 14z",
  buzz: "M30 54c0-20 8-28 20-28s20 8 20 28c-4-10-10-14-20-14s-16 4-20 14z",
};
const SHAPE_FOR: Record<string, keyof typeof SHAPES> = {
  "layered-bob": "bob", "curtain-bangs": "bangs", "long-layers": "long", "pixie-cut": "buzz", shag: "bangs", "wolf-cut": "long",
  mullet: "long", "curly-top": "curly", "bowl-cut": "bangs", "messy-waves": "long", "buzz-cut": "buzz", "taper-fade": "buzz", undercut: "buzz", "shaved-sides": "buzz",
  "crew-cut": "buzz", "french-crop": "bangs", "two-block": "bangs", "middle-part": "bangs", "curly-fringe": "curly", "man-bun": "long", "butterfly-cut": "long", "long-bob": "bob", "beach-waves": "long", "hime-cut": "long", "blunt-bob": "bob", "wispy-bangs": "bangs", "face-framing-layers": "long", "c-curl": "bob", "curly-shag": "curly",
  "mid-fade": "buzz", "caesar-cut": "bangs", "high-and-tight": "buzz", "spiky-hair": "buzz", "long-flow": "long", "dreadlocks": "long", "french-bob": "bob", "box-braids": "long", "high-ponytail": "long", "messy-bun": "bangs", "long-curls": "curly", "sleek-straight": "long",
};
/** Placeholder illustration until the catalog serves real thumbnails. */
export function HairThumb({ styleId, hair, thumbnailUrl }: { styleId: string; hair: string; thumbnailUrl?: string | null }) {
  if (thumbnailUrl) return <img src={thumbnailUrl} alt="" className="k-thumb-img" loading="lazy" decoding="async" />;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="k-thumb-svg">
      <ellipse cx="50" cy="60" rx="20" ry="26" fill="var(--muted)" />
      <path d={SHAPES[SHAPE_FOR[styleId] ?? "short"]} fill={hair} />
    </svg>
  );
}
