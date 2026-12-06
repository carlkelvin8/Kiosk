import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, Header, Stepper, ThemeToggle, initTheme, resolveTheme, THEME_KEY } from "./index";

describe("theme", () => {
  it("defaults to dark", () => { expect(resolveTheme()).toBe("dark"); });
  it("reads storage", () => { localStorage.setItem(THEME_KEY, "light"); expect(resolveTheme()).toBe("light"); });
  it("ignores junk in storage", () => { localStorage.setItem(THEME_KEY, "pink"); expect(resolveTheme()).toBe("dark"); });
  it("URL param wins over storage when allowed", () => {
    localStorage.setItem(THEME_KEY, "dark");
    window.history.pushState({}, "", "/?theme=light");
    expect(resolveTheme({ allowUrl: true })).toBe("light");
    expect(resolveTheme()).toBe("dark");
    window.history.pushState({}, "", "/");
  });
  it("survives a throwing localStorage", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    expect(resolveTheme()).toBe("dark");
    spy.mockRestore();
  });
});

describe("ThemeToggle", () => {
  it("toggles data-theme, persists, and updates its label", async () => {
    initTheme();
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
  });
});

describe("components", () => {
  it("Stepper fills N segments", () => {
    const { container } = render(<Stepper step={3} />);
    expect(container.querySelectorAll('[data-filled="true"]')).toHaveLength(3);
    expect(container.querySelectorAll(".hx-stepper__seg")).toHaveLength(4);
  });
  it("Header shows step text", () => {
    render(<Header step={2} name="Scan" />);
    expect(screen.getByText("Step 2 of 4 · Scan")).toBeInTheDocument();
  });
  it("Button is a real button and fires onClick", async () => {
    const fn = vi.fn();
    render(<Button arrow onClick={fn}>Go</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(fn).toHaveBeenCalled();
  });
});
