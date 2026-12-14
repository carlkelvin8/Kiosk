import { act, cleanup, render, screen } from "@testing-library/react";
import { creditsChanged } from "./components/Shell";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEMO_ADMIN, DEMO_DEV, DEMO_VIEWER, DemoAdminApi } from "./api/demo";
import { countImages, parseAmount, phTime, validateReloadPayment } from "./api/types";

const PAY = { reference: "1234567890123", amount: 1500, billName: "Ricky Reyes Salon Inc.", billTin: "123-456-789-000", billAddress: "Mandaluyong City", billEmail: "billing@example.com" };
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
      if (who === DEMO_VIEWER) {
        expect(document.body.textContent).not.toMatch(/PHP|GCash|TIN\b|Request reload/); // no payment or invoice data for staff
      }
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
    await api.requestReload(b.branch, 200, PAY);
    await expect(api.requestReload(b.branch, 100, PAY)).rejects.toThrow(/already/);
    expect(await api.reloadRequests()).toHaveLength(1); // admins read their requests (with invoice details); staff do not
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
    await api.requestReload(b.branch, 100, PAY);
    await api.signOut();
    await open(DEMO_DEV, api);
    await userEvent.setup().click(await screen.findByRole("link", { name: "Developer" }));
    expect(await screen.findByRole("heading", { name: "Reload requests" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Approve and reload" })).toBeInTheDocument();
    expect(screen.getAllByText(/reload request waiting/).length).toBeGreaterThan(0);
    expect(screen.getByText("GCash ref 1234567890123")).toBeInTheDocument();
    expect(screen.getByText("PHP 1,500.00")).toBeInTheDocument();
    expect(screen.getByText("Ricky Reyes Salon Inc.")).toBeInTheDocument();
  });
  it("reads peso amounts strictly and uses a GCash reference only once", async () => {
    expect(parseAmount("1,500")).toBe(1500); expect(parseAmount("₱ 1,500.50")).toBe(1500.5); expect(parseAmount("1500")).toBe(1500);
    for (const bad of ["1500,50", "1.5.0", "0.004", "", "abc", "1,50"]) expect(parseAmount(bad)).toBeNaN();
    expect(validateReloadPayment({ ...PAY, amount: 0.5 })).not.toBeNull();
    const api = new DemoAdminApi();
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const [a, b] = await api.credits();
    await api.requestReload(a.branch, 100, PAY);
    await expect(api.requestReload(b.branch, 100, { ...PAY, reference: "1234 5678 90123" })).rejects.toThrow(/already used/);
  });
  it("keeps the cursor where it is in the payment form when the page refreshes", async () => {
    const api = new DemoAdminApi();
    await open(DEMO_ADMIN, api);
    const u = userEvent.setup();
    await u.click(await screen.findByRole("link", { name: "Usage" }));
    await u.click((await screen.findAllByRole("button", { name: "Request reload" }))[0]);
    const amount = await screen.findByLabelText("Amount paid");
    await u.click(amount); await u.type(amount, "15");
    await act(async () => { creditsChanged(); await new Promise((r) => setTimeout(r, 50)); }); // the credits reload and the page re-renders
    expect(document.activeElement).toBe(amount);
    await u.type(amount, "00");
    expect(amount).toHaveValue("1500");
    expect(screen.getByLabelText("GCash reference number")).toHaveValue("");
  });
  it("shows request times in Philippine time", () => {
    expect(phTime("2026-12-31T16:30:00Z")).toMatch(/Jan 1/);
  });
  it("a reload needs a GCash reference and invoice details", async () => {
    expect(validateReloadPayment(PAY)).toBeNull();
    expect(validateReloadPayment({ ...PAY, billTin: "" })).toBeNull();
    for (const bad of [{ reference: "" }, { reference: "abc123" }, { amount: 0 }, { billName: "" }, { billTin: "abc" }, { billAddress: "" }, { billEmail: "nope" }]) {
      expect(validateReloadPayment({ ...PAY, ...bad })).not.toBeNull();
    }
    const api = new DemoAdminApi();
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const [b] = await api.credits();
    await expect(api.requestReload(b.branch, 100, { ...PAY, reference: "" })).rejects.toThrow(/reference/);
  });
  it("Request reload shows the GCash QR, then sends the payment and invoice details", async () => {
    const api = new DemoAdminApi();
    await open(DEMO_ADMIN, api);
    const u = userEvent.setup();
    await u.click(await screen.findByRole("link", { name: "Usage" }));
    await u.click((await screen.findAllByRole("button", { name: "Request reload" }))[0]);
    const dlg = await screen.findByRole("dialog");
    expect(screen.getByAltText(/GCash QR/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Send reload request" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/reference/);
    await u.type(screen.getByLabelText("GCash reference number"), "1234 567 890123");
    await u.type(screen.getByLabelText("Amount paid"), "1,500");
    await u.type(screen.getByLabelText("Bill to (name or company)"), "Ricky Reyes Salon Inc.");
    await u.type(screen.getByLabelText("Billing address"), "Mandaluyong City");
    await u.type(screen.getByLabelText("Send the invoice to (email)"), "billing@example.com");
    await u.click(screen.getByRole("button", { name: "Send reload request" }));
    expect(dlg).not.toBeInTheDocument();
    expect(await screen.findAllByText("Waiting for developer")).toHaveLength(1);
    const [r] = (await api.credits()).filter((c) => c.request);
    expect(r.request!.images).toBe(100);
  });
});
