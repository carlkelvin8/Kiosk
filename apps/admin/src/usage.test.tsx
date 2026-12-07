import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEMO_ADMIN, DEMO_VIEWER, DemoAdminApi } from "./api/demo";
import { summarizeUsage, type Usage } from "./api/types";

const usage: Usage = {
  costPerImageUsd: 0.07,
  days: [{ day: "2026-12-07", images: 10, costUsd: 0.7 }, { day: "2026-12-01", images: 5, costUsd: 0.35 }, { day: "2026-11-30", images: 100, costUsd: 7 }],
  reloads: [{ id: "r1", amountUsd: 5, at: "2026-12-01T03:00:00Z" }],
};

describe("usage summary", () => {
  it("charges only days from the first reload and counts images", () => {
    const s = summarizeUsage(usage, "2026-12-07");
    expect(s.spent).toBeCloseTo(1.05);
    expect(s.remaining).toBeCloseTo(3.95);
    expect(s).toMatchObject({ imagesToday: 10, imagesMonth: 15, imagesTotal: 115, imagesLeft: 56, level: "ok" });
  });
  it("warns when low or used up, and says nothing is tracked without a reload", () => {
    expect(summarizeUsage({ ...usage, reloads: [{ id: "r", amountUsd: 2, at: "2026-12-01" }] }, "2026-12-07").level).toBe("low");
    expect(summarizeUsage({ ...usage, reloads: [{ id: "r", amountUsd: 1, at: "2026-12-01" }] }, "2026-12-07").level).toBe("empty");
    expect(summarizeUsage({ ...usage, reloads: [] }, "2026-12-07")).toMatchObject({ level: "none", spent: 0 });
  });
});

async function open(who: { email: string; password: string }) {
  window.location.hash = "#/";
  const api = new DemoAdminApi();
  await api.signIn(who.email, who.password);
  render(<App api={api} />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("link", { name: "Usage" }));
  return { u, api };
}

describe("usage page", () => {
  it("lets an admin record a reload", async () => {
    const { u, api } = await open(DEMO_ADMIN);
    await u.type(await screen.findByLabelText("Amount (USD)"), "50");
    await u.click(screen.getByRole("button", { name: "Add reload" }));
    await waitFor(async () => expect((await api.usage()).reloads.map((r) => r.amountUsd)).toEqual([50]));
    expect(await screen.findByRole("button", { name: "Remove reload of $50.00" })).toBeInTheDocument();
  });
  it("shows staff the numbers but no budget controls", async () => {
    await open(DEMO_VIEWER);
    expect(await screen.findByText("Images generated")).toBeInTheDocument();
    expect(screen.queryByLabelText("Amount (USD)")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add reload" })).not.toBeInTheDocument();
  });
});
