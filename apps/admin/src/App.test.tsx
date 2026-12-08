import { daysAgo } from "./api/insights";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { initTheme } from "@hairapp/ui";
import { App } from "./App";
import { DEMO_ADMIN, DEMO_VIEWER, DemoAdminApi } from "./api/demo";

let api: DemoAdminApi;
beforeEach(() => { api = new DemoAdminApi(); window.location.hash = "#/"; initTheme(); document.documentElement.dataset.theme = "dark"; });

async function open(as: { email: string; password: string } = DEMO_ADMIN) {
  const u = userEvent.setup();
  render(<App api={api} />);
  await u.type(await screen.findByLabelText("Email"), as.email);
  await u.type(screen.getByLabelText("Password"), as.password);
  await u.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Overview" });
  return u;
}
const nav = (u: ReturnType<typeof userEvent.setup>, name: string) => u.click(screen.getByRole("link", { name }));
const row = (name: string) => within(screen.getByRole("table")).getByText(name).closest("tr")!;

describe("sign in", () => {
  it("rejects a wrong password with a clear message and clears the field", async () => {
    const u = userEvent.setup(); render(<App api={api} />);
    await u.type(await screen.findByLabelText("Email"), DEMO_ADMIN.email);
    await u.type(screen.getByLabelText("Password"), "wrong");
    await u.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.queryByRole("heading", { name: "Overview" })).not.toBeInTheDocument();
  });
  it("asks before signing out; Cancel keeps you in", async () => {
    const u = await open();
    await u.click(screen.getByRole("button", { name: "Sign out" }));
    await u.click(within(screen.getByRole("dialog", { name: "Sign out?" })).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Sign out" }));
    await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });
  it("shows the password only on request", async () => {
    const u = userEvent.setup(); render(<App api={api} />);
    const field = await screen.findByLabelText("Password");
    expect(field).toHaveAttribute("type", "password");
    await u.click(screen.getByRole("button", { name: "Show password" }));
    expect(field).toHaveAttribute("type", "text");
  });
  it("collapses the sidebar, keeps link names and remembers the choice", async () => {
    localStorage.removeItem("hairapp-admin-side");
    const u = await open();
    await u.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("title", "Settings");
    expect(localStorage.getItem("hairapp-admin-side")).toBe("collapsed");
    localStorage.removeItem("hairapp-admin-side");
  });
});

describe("overview", () => {
  it("shows KPIs that match the data source", async () => {
    await open();
    const o = await api.overview();
    const online = screen.getByText("Kiosks online").closest(".kpi")!;
    await waitFor(() => expect(online).toHaveTextContent(`${o.kiosksOnline} / ${o.kiosksTotal}`));
    expect(online).toHaveTextContent(`${o.needsAttention} need`);
    const week = await api.allSessions({ from: daysAgo(6) });
    await waitFor(() => expect(screen.getByText("Sessions", { selector: ".kpilabel" }).closest(".kpi")).toHaveTextContent(String(week.length)));
    expect(screen.getByText("Prints", { selector: ".kpilabel" }).closest(".kpi")).toHaveTextContent(String(week.filter((r) => r.printed).length));
    expect(screen.getByText("Conversion").closest(".kpi")).toHaveTextContent(/vs previous 7 days/);
    expect(screen.getByText("Sample data")).toBeInTheDocument();
  });
  it("the period switch rescopes the numbers to 30 days", async () => {
    const u = await open();
    await u.click(screen.getByRole("radio", { name: "Last 30 days" }));
    const month = await api.allSessions({ from: daysAgo(29) });
    await waitFor(() => expect(screen.getByText("Sessions", { selector: ".kpilabel" }).closest(".kpi")).toHaveTextContent(month.length.toLocaleString("en")));
    expect(within(screen.getByRole("list", { name: "Sessions per day" })).getAllByRole("listitem")).toHaveLength(30);
  });
  it("labels every status with text, not just colour", async () => {
    await open();
    await within(await screen.findByRole("table")).findByText("Kiosk 07");
    expect(within(row("Kiosk 07")).getByText("Offline")).toBeInTheDocument();
    expect(within(row("Kiosk 06")).getByText("Updating")).toBeInTheDocument();
    expect(within(row("Kiosk 01")).getByText("Online")).toBeInTheDocument();
  });
  it("filters the fleet: All, Online, Needs attention", async () => {
    const u = await open();
    await within(await screen.findByRole("table")).findByText("Kiosk 07");
    await u.click(screen.getByRole("tab", { name: "Needs attention" }));
    const names = () => screen.getAllByRole("row").slice(1).map((r) => r.querySelector("strong")?.textContent);
    expect(names()).toEqual(["Kiosk 03", "Kiosk 07", "Kiosk 11", "Kiosk 12", "Kiosk 13", "Kiosk 15"]);
    await u.click(screen.getByRole("tab", { name: "Online" }));
    expect(names()).not.toContain("Kiosk 07"); expect(names()).toContain("Kiosk 01"); expect(names()).toContain("Kiosk 06");
  });
  it("charts seven days with today marked, top-5 ranks and alerts", async () => {
    await open();
    const bars = await screen.findByRole("list", { name: "Sessions per day" });
    expect(screen.getByRole("img", { name: /Sessions per day/ })).toBeInTheDocument();
    const items = within(bars).getAllByRole("listitem");
    expect(items).toHaveLength(7);
    expect(items[6]).toHaveAccessibleName(/\(today\)/);
    expect(items[0]).not.toHaveAccessibleName(/today/);
    const pop = screen.getByRole("heading", { name: "Popular hairstyles" }).closest("section")!;
    await waitFor(() => expect(within(pop).getAllByRole("listitem")).toHaveLength(5));
    expect(await screen.findByText("Paper low", { selector: "small" }, { timeout: 3000 }).catch(() => screen.getAllByText("Paper low")[0])).toBeInTheDocument();
  });
  it("Restart queues a command for that kiosk", async () => {
    const u = await open();
    await u.click(await screen.findByRole("button", { name: "Restart Kiosk 02" }));
    expect(api.pendingCommands("k2")).toEqual(["restart"]);
    expect(await screen.findByText("Restart sent to Kiosk 02")).toBeInTheDocument();
  });
  it("Push update validates and raises an update alert for every kiosk", async () => {
    const u = await open();
    await u.click(screen.getByRole("button", { name: "Push update" }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByRole("button", { name: "Push to all kiosks" })).toBeDisabled();
    await u.type(within(dlg).getByLabelText("Version"), "9.9.9");
    await u.click(within(dlg).getByRole("button", { name: "Push to all kiosks" }));
    expect(await screen.findByText(/Update 9\.9\.9 queued for 15 kiosks/)).toBeInTheDocument();
    expect((await api.alerts()).filter((a) => a.kind === "update")).toHaveLength(15);
  });
  it("the theme toggle switches and remembers the choice", async () => {
    const u = await open();
    await u.click(screen.getAllByRole("button", { name: /switch to light mode/i })[0]);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("hairappTheme")).toBe("light");
  });
});

describe("kiosks", () => {
  it("adds a kiosk, shows its pairing code, and it appears Online after it reports in", async () => {
    const u = await open();
    await nav(u, "Kiosks");
    await u.click(await screen.findByRole("button", { name: "Add kiosk" }));
    const dlg = await screen.findByRole("dialog");
    await u.type(within(dlg).getByLabelText("Name"), "Kiosk 16");
    await u.type(within(dlg).getByLabelText("Site"), "Lobby");
    await u.click(within(dlg).getByRole("button", { name: "Create kiosk" }));
    const code = (await within(dlg).findByLabelText("Pairing code")).textContent!;
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    await u.click(within(dlg).getByRole("button", { name: "Done" }));
    expect(within(await screen.findByText("Kiosk 16").then((e) => e.closest("tr")!)).getByText("Offline")).toBeInTheDocument();
    api.simulateHeartbeat((await api.fleet()).find((k) => k.name === "Kiosk 16")!.id);
    await nav(u, "Overview"); await nav(u, "Kiosks");
    await screen.findByRole("heading", { name: "Kiosks" }); await screen.findByRole("link", { name: "Kiosk 01" });
    while (!screen.queryByText("Kiosk 16")) await u.click(screen.getByRole("button", { name: "Next" }));
    expect(within((await screen.findByText("Kiosk 16")).closest("tr")!).getByText("Online")).toBeInTheDocument();
  });
  it("renames a kiosk, resets pairing after confirmation, and can retire it", async () => {
    const u = await open();
    await nav(u, "Kiosks");
    await u.click(await screen.findByRole("link", { name: "Kiosk 02" }));
    const name = await screen.findByLabelText("Name");
    await u.clear(name); await u.type(name, "Front door");
    await u.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("heading", { name: "Front door" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /Unpair/ }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Make new code" }));
    expect(await screen.findByLabelText("Pairing code")).toHaveTextContent(/^[A-Z2-9]{8}$/);
    await u.click(screen.getByRole("button", { name: "Retire kiosk" }));
    expect(await screen.findByRole("button", { name: "Restore kiosk" })).toBeInTheDocument();
  });
  it("edits and deletes a kiosk straight from the list", async () => {
    const u = await open();
    await nav(u, "Kiosks");
    await u.click(await screen.findByRole("button", { name: "Edit Kiosk 03" }));
    const dlg = await screen.findByRole("dialog");
    const name = within(dlg).getByLabelText("Name");
    await u.clear(name); await u.type(name, "Back door");
    await u.click(within(dlg).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("link", { name: "Back door" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Delete Back door" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Back door" })).not.toBeInTheDocument());
  });
  it("deleting needs confirmation and removes it from the list", async () => {
    const u = await open();
    await nav(u, "Kiosks");
    await u.click(await screen.findByRole("link", { name: "Kiosk 05" }));
    await u.click(await screen.findByRole("button", { name: "Delete" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    await screen.findByRole("heading", { name: "Kiosks" });
    await waitFor(() => expect(screen.queryByRole("link", { name: "Kiosk 05" })).not.toBeInTheDocument());
  });
});

describe("hairstyles", () => {
  it("adds, disables everywhere, disables per kiosk, and deletes", async () => {
    const u = await open();
    await nav(u, "Hairstyles");
    await u.click(await screen.findByRole("button", { name: "Add hairstyle" }));
    let dlg = await screen.findByRole("dialog");
    await u.type(within(dlg).getByLabelText("Name"), "Fringe");
    await u.selectOptions(within(dlg).getByLabelText("Category"), "WOMEN");
    await u.click(within(dlg).getByRole("button", { name: "Save" }));
    await screen.findByText("Fringe");
    expect((await api.styles()).find((s) => s.name === "Fringe")).toMatchObject({ category: "WOMEN", enabled: true, slug: "fringe" });

    await u.click(screen.getByRole("switch", { name: "Fringe enabled everywhere" }));
    await waitFor(async () => expect((await api.styles()).find((s) => s.name === "Fringe")!.enabled).toBe(false));

    const card = screen.getByText("Fringe").closest("li")!;
    await u.click(within(card).getByRole("button", { name: "Kiosks" }));
    dlg = await screen.findByRole("dialog");
    await u.click(await within(dlg).findByRole("checkbox", { name: /Kiosk 01/ }));
    const id = (await api.styles()).find((s) => s.name === "Fringe")!.id;
    await waitFor(async () => expect(await api.disabledKiosks(id)).toEqual(["k1"]));
    await u.click(within(dlg).getByRole("button", { name: "Done" }));

    await u.click(screen.getByRole("button", { name: "Delete Fringe" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("Fringe")).not.toBeInTheDocument());
  });
  it("filters by category and rejects a non-image thumbnail", async () => {
    const u = await open();
    const raw = userEvent.setup({ applyAccept: false }); // bypass the file picker's accept filter, as a drag-and-drop would
    await nav(u, "Hairstyles");
    await screen.findByText("Textured crop");
    await u.click(screen.getByRole("tab", { name: "Women" }));
    expect(screen.queryByText("Textured crop")).not.toBeInTheDocument(); expect(screen.getByText("Layered bob")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Add hairstyle" }));
    const dlg = await screen.findByRole("dialog");
    await raw.upload(within(dlg).getByLabelText(/Thumbnail/), new File(["x"], "evil.svg", { type: "image/svg+xml" }));
    expect(await within(dlg).findByRole("alert")).toHaveTextContent("Use a PNG, JPEG or WebP image.");
  });
});

describe("sessions", () => {
  it("paginates 20 at a time without personal data columns", async () => {
    const u = await open();
    await nav(u, "Sessions");
    const total = (await api.sessions(0, 1)).total; const pages = Math.ceil(total / 20);
    expect(await screen.findByText(`Page 1 of ${pages} · ${total} sessions`)).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(21);
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await u.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText(new RegExp(`Page 2 of ${pages}`))).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Kiosk", "Started", "Duration", "Style", "Color", "Printed", "Sent to phone"]);
  });
});

describe("settings and users", () => {
  it("blocks invalid values and saves valid ones", async () => {
    const u = await open();
    await nav(u, "Settings");
    const idle = await screen.findByLabelText(/Idle timeout/);
    await u.clear(idle); await u.type(idle, "5");
    expect(await screen.findByRole("alert")).toHaveTextContent("15 to 600");
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
    await u.clear(idle); await u.type(idle, "90");
    await u.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Settings saved")).toBeInTheDocument();
    expect((await api.settings()).idleTimeoutS).toBe(90);
  });
  it("limits and saves the daily AI preview cap", async () => {
    const u = await open();
    await nav(u, "Settings");
    const cap = await screen.findByLabelText(/AI previews per kiosk per day/);
    await u.clear(cap); await u.type(cap, "5");
    expect(await screen.findByRole("alert")).toHaveTextContent("10 to 5000");
    await u.clear(cap); await u.type(cap, "120");
    await u.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Settings saved")).toBeInTheDocument();
    expect((await api.settings()).previewDailyCap).toBe(120);
  });
  it("creates a viewer (short passwords blocked), changes a role, and removes a user", async () => {
    const u = await open();
    await nav(u, "Settings");
    await u.type(await screen.findByLabelText("Email"), "new@staff.test");
    await u.type(screen.getByLabelText("Temporary password"), "short");
    expect(screen.getByRole("button", { name: "Add user" })).toBeDisabled();
    await u.clear(screen.getByLabelText("Temporary password")); await u.type(screen.getByLabelText("Temporary password"), "a-long-enough-pass");
    await u.click(screen.getByRole("button", { name: "Add user" }));
    expect(await screen.findByText("new@staff.test")).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText("Role for new@staff.test"), "admin");
    await waitFor(async () => expect((await api.admins()).find((a) => a.email === "new@staff.test")!.role).toBe("admin"));
    await u.click(screen.getByRole("button", { name: "Remove new@staff.test" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove user" }));
    await waitFor(() => expect(screen.queryByText("new@staff.test")).not.toBeInTheDocument());
  });
  it("won't let you demote or remove yourself", async () => {
    const u = await open();
    await nav(u, "Settings");
    expect(await screen.findByLabelText(`Role for ${DEMO_ADMIN.email}`)).toBeDisabled();
    expect(screen.queryByRole("button", { name: `Remove ${DEMO_ADMIN.email}` })).not.toBeInTheDocument();
  });
  it("removes sample data after confirmation and the chip goes away", async () => {
    const u = await open();
    await nav(u, "Settings");
    await u.click(await screen.findByRole("button", { name: "Remove sample data" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove" }));
    await waitFor(async () => expect((await api.overview()).isSample).toBe(false));
    await nav(u, "Overview");
    await waitFor(() => expect(screen.queryByText("Sample data")).not.toBeInTheDocument());
  });
});

describe("viewer role", () => {
  it("is read only: no add/push, restart disabled, settings locked, no user management", async () => {
    const u = await open(DEMO_VIEWER);
    expect(screen.queryByRole("button", { name: "Add kiosk" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Push update" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Restart Kiosk 01" })).toBeDisabled();
    expect(screen.getByText("Staff (read only)")).toBeInTheDocument();
    await nav(u, "Settings");
    expect(await screen.findByLabelText(/Idle timeout/)).toBeDisabled();
    expect(screen.queryByRole("heading", { name: "Dashboard users" })).not.toBeInTheDocument();
    await nav(u, "Hairstyles");
    expect(await screen.findByRole("switch", { name: "Textured crop enabled everywhere" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Add hairstyle" })).not.toBeInTheDocument();
  });
});
