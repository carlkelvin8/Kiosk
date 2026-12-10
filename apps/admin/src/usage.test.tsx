import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEMO_ADMIN, DEMO_DEV, DEMO_VIEWER, DemoAdminApi } from "./api/demo";
import { countImages } from "./api/types";
import { dayOf } from "./api/insights";

describe("image counts", () => {
  it("adds up today, this month and all days", () => {
    const days = [{ day: "2026-12-07", images: 10 }, { day: "2026-12-01", images: 5 }, { day: "2026-11-30", images: 100 }];
    expect(countImages(days, "2026-12-07")).toEqual({ today: 10, month: 15, total: 115 });
    expect(countImages([], "2026-12-07")).toEqual({ today: 0, month: 0, total: 0 });
  });
});

async function open(who: { email: string; password: string }, api = new DemoAdminApi()) {
  window.location.hash = "#/";
  await api.signIn(who.email, who.password);
  render(<App api={api} />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("link", { name: "Usage" }));
}

describe("days", () => {
  it("are Philippine days, whatever the computer's time zone", () => {
    expect(dayOf(new Date("2026-12-07T15:59:00Z"))).toBe("2026-12-07");
    expect(dayOf(new Date("2026-12-07T16:00:00Z"))).toBe("2026-12-08");
  });
});

describe("usage page", () => {
  it("shows usage only, with no dollar amounts, to admins and staff", async () => {
    for (const who of [DEMO_ADMIN, DEMO_VIEWER]) {
      await open(who);
      expect(await screen.findByText("Images generated")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Daily generations" })).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\$|budget|price|cost|spent/i);
      cleanup();
    }
  });
});

describe("branch AI credits and reloads", () => {
  it("client asks for a reload; only the developer approves it, which raises that branch's allowance", async () => {
    const api = new DemoAdminApi();
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const [b] = await api.credits();
    expect(b.allowance).toBe(b.monthlyLimit); expect(b.request).toBeNull();
    await api.requestReload(b.branch, 200);
    await expect(api.requestReload(b.branch, 100)).rejects.toThrow(/already/);
    await expect(api.reloadRequests()).rejects.toThrow();
    const req = (await api.credits()).find((x) => x.branch === b.branch)!.request!;
    await expect(api.decideReload(req.id, true)).rejects.toThrow();
    await api.signOut();
    await api.signIn(DEMO_DEV.email, DEMO_DEV.password);
    expect((await api.reloadRequests()).filter((r) => r.status === "pending")).toHaveLength(1);
    await api.decideReload(req.id, true);
    const after = (await api.credits()).find((x) => x.branch === b.branch)!;
    expect(after.reloaded).toBe(200); expect(after.allowance).toBe(b.monthlyLimit + 200); expect(after.request).toBeNull();
  });
  it("clients cannot change the monthly limit or see the developer account", async () => {
    const api = new DemoAdminApi();
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const s = await api.settings();
    await expect(api.saveSettings({ ...s, aiMonthlyLimit: 500 })).rejects.toThrow(/developer/);
    await api.saveSettings({ ...s, idleTimeoutS: 90 });
    expect((await api.admins()).some((u) => u.role === "developer")).toBe(false);
  });
  it("shows a developer page with the waiting request, and a request button for the client", async () => {
    const api = new DemoAdminApi();
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const [b] = await api.credits();
    await api.requestReload(b.branch, 100);
    await api.signOut();
    await open(DEMO_DEV, api);
    await userEvent.setup().click(await screen.findByRole("link", { name: "Developer" }));
    expect(await screen.findByRole("heading", { name: "Reload requests" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Approve and reload" })).toBeInTheDocument();
    expect(screen.getAllByText(/reload request waiting/).length).toBeGreaterThan(0);
  });
});
