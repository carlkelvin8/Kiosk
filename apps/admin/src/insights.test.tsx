import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEMO_ADMIN, DEMO_VIEWER, DemoAdminApi } from "./api/demo";
import { colorName, funnel, popularColors, popularStyles, previewSummary, toCsv } from "./api/insights";
import type { SessionRow } from "./api/types";

const row = (over: Partial<SessionRow>): SessionRow => ({ id: "1", kioskName: "K", startedAt: "2026-12-07T10:00:00Z", durationS: 10, styleName: null, colorHex: null, printed: false, sentToPhone: false, ...over });

describe("insight helpers", () => {
  it("names dye colors, counts them and builds the funnel", () => {
    expect(colorName("#1b100d")).toBe("Natural 3-0");
    expect(colorName("#123456")).toBe("#123456");
    const rows = [row({ styleName: "Bob", colorHex: "#1B100D", printed: true }), row({ colorHex: "#1b100d" }), row({})];
    expect(popularColors(rows)).toEqual([{ hex: "#1B100D", name: "Natural 3-0", uses: 2 }]);
    expect(funnel(rows).map(([, n]) => n)).toEqual([3, 1, 1]);
  });
  it("ranks styles for men or women, counting unisex under both", () => {
    const styles = [{ name: "Fade", category: "MEN" as const }, { name: "Bob", category: "WOMEN" as const }, { name: "Mullet", category: "UNISEX" as const }];
    const rows = ["Fade", "Fade", "Bob", "Mullet", null].map((styleName) => ({ styleName }));
    expect(popularStyles(rows, styles, "MEN").map((x) => x.name)).toEqual(["Fade", "Mullet"]);
    expect(popularStyles(rows, styles, "WOMEN").map((x) => x.name)).toEqual(["Bob", "Mullet"]);
    expect(popularStyles(rows, styles, "all")).toHaveLength(3);
  });
  it("summarizes preview results by reason and kiosk", () => {
    const s = previewSummary([
      { day: "d", kioskId: "a", kioskName: "A", outcome: "ok", n: 3 }, { day: "d", kioskId: "a", kioskName: "A", outcome: "provider_no_credit", n: 2 },
    ]);
    expect(s).toMatchObject({ ok: 3, failed: 2, reasons: [{ label: "Out of AI credits", n: 2 }], kiosks: [{ name: "A", ok: 3, failed: 2 }] });
  });
  it("quotes CSV cells and neutralizes spreadsheet formulas", () => {
    expect(toCsv(["a", "b"], [['=HYPERLINK("x")', "y,z"]])).toBe('a,b\r\n"\'=HYPERLINK(""x"")","y,z"\r\n');
  });
});

async function open(who: { email: string; password: string }) {
  window.location.hash = "#/";
  const api = new DemoAdminApi();
  await api.signIn(who.email, who.password);
  render(<App api={api} />);
  return { u: userEvent.setup(), api };
}

describe("new pages", () => {
  it("warns on the overview when previews failed today", async () => {
    await open(DEMO_ADMIN);
    expect(await screen.findByText(/2 of 29 previews failed today/)).toBeInTheDocument();
  });
  it("shows insights, and the activity log to admins only", async () => {
    const { u } = await open(DEMO_ADMIN);
    await u.click(await screen.findByRole("link", { name: "Insights" }));
    expect(await screen.findByRole("heading", { name: "Popular colors" })).toBeInTheDocument();
    await u.click(screen.getByRole("link", { name: "Activity" }));
    expect(await screen.findByRole("heading", { name: "Activity" })).toBeInTheDocument();
  });
  it("hides activity from staff", async () => {
    await open(DEMO_VIEWER);
    await screen.findByRole("link", { name: "Insights" });
    expect(screen.queryByRole("link", { name: "Activity" })).not.toBeInTheDocument();
  });
  it("changes your own password only when both entries match", async () => {
    const { u, api } = await open(DEMO_VIEWER);
    await u.click(await screen.findByRole("link", { name: "Settings" }));
    await u.type(await screen.findByLabelText("New password"), "another-long-one");
    await u.type(screen.getByLabelText("Repeat new password"), "another-long-on");
    expect(screen.getByRole("button", { name: "Change password" })).toBeDisabled();
    await u.type(screen.getByLabelText("Repeat new password"), "e");
    await u.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(async () => { await api.signOut(); await expect(api.signIn(DEMO_VIEWER.email, "another-long-one")).resolves.toBeTruthy(); });
  });
});
