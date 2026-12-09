import { describe, expect, it } from "vitest";
import { revealAt } from "./screens/Result";

describe("before/after reveal", () => {
  it("starts on before, sweeps to after, then rests in the middle", () => {
    expect(revealAt(0)).toBe(100);
    expect(revealAt(500)).toBe(100);
    expect(revealAt(1300)).toBeCloseTo(50);
    expect(revealAt(2500)).toBe(0);
    expect(revealAt(3600)).toBe(50);
    expect(revealAt(60_000)).toBe(50);
  });
});
