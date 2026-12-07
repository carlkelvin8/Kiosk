import { describe, expect, it } from "vitest";
import { summarizeUsage, withActualCosts, type Usage } from "./api/types";

const base: Usage = {
  costPerImageUsd: 0.07, source: "estimate",
  reloads: [{ id: "r1", amountUsd: 5, at: "2026-12-06T10:00:00Z" }],
  days: [{ day: "2026-12-07", images: 10, costUsd: 0.7 }, { day: "2026-12-06", images: 80, costUsd: 5.6 }, { day: "2026-01-01", images: 1, costUsd: 0.07 }],
};

describe("actual OpenAI costs", () => {
  it("replaces estimates, keeps today's until reported, and leaves days outside the window", () => {
    const u = withActualCosts(base, { from: "2026-06-11", days: [{ day: "2026-12-06", costUsd: 1.8 }, { day: "2026-12-05", costUsd: 0.2 }] }, "2026-12-07");
    expect(u.source).toBe("openai");
    expect(u.days.map((d) => [d.day, d.images, d.costUsd])).toEqual([["2026-12-07", 10, 0.7], ["2026-12-06", 80, 1.8], ["2026-12-05", 0, 0.2], ["2026-01-01", 1, 0.07]]);
    expect(summarizeUsage(u, "2026-12-07").remaining).toBeCloseTo(2.5);
  });
});
