import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEMO_ADMIN, DEMO_VIEWER, DemoAdminApi } from "./api/demo";
import { countImages } from "./api/types";
import { dayOf } from "./api/insights";

describe("image counts", () => {
  it("adds up today, this month and all days", () => {
    const days = [{ day: "2026-12-07", images: 10 }, { day: "2026-12-01", images: 5 }, { day: "2026-11-30", images: 100 }];
    expect(countImages(days, "2026-12-07")).toEqual({ today: 10, month: 15, total: 115 });
    expect(countImages([], "2026-12-07")).toEqual({ today: 0, month: 0, total: 0 });
  });
});

async function open(who: { email: string; password: string }) {
  window.location.hash = "#/";
  const api = new DemoAdminApi();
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
  it("shows usage only, with nothing about money, to admins and staff", async () => {
    for (const who of [DEMO_ADMIN, DEMO_VIEWER]) {
      await open(who);
      expect(await screen.findByText("Images generated")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Daily generations" })).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\$|credit|budget|reload|price|cost|spent/i);
      cleanup();
    }
  });
});
