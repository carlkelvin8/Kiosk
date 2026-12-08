import { describe, expect, it } from "vitest";
import { HAIR_COLORS } from "./colors";

/** Perceptual (OKLab) distance between two hex colors, times 100. */
function distance(a: string, b: string): number {
  const lab = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const x = lab(a), y = lab(b);
  return 100 * Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!);
}

describe("hair color swatches", () => {
  it("gives every shade its own hex, so history can name it", () => {
    expect(new Set(HAIR_COLORS.map((c) => c.hex.toUpperCase())).size).toBe(HAIR_COLORS.length);
  });
  it("keeps shades shown together visibly different", () => {
    const close = HAIR_COLORS.flatMap((a, i) => HAIR_COLORS.slice(i + 1)
      .filter((b) => b.group === a.group && distance(a.hex, b.hex) < 6)
      .map((b) => `${a.id} ~ ${b.id}`));
    expect(close).toEqual([]);
  });
});
