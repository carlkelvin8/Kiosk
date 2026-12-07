import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StaffPanel } from "./components/StaffPanel";
import { App } from "./App";
import { ApiError, type KioskApi } from "./api/client";
import { seedCatalog } from "./catalog";
import { alwaysReady } from "./camera/detector";
import type { Deps } from "./session/session";

describe("staff panel", () => {
  it("locks out after 5 wrong PINs, even for the right PIN", async () => {
    const user = userEvent.setup();
    render(<StaffPanel api={null} pin="1234" onClose={() => {}} />);
    for (let i = 0; i < 5; i++) {
      await user.type(screen.getByLabelText("Staff PIN"), "0000");
      await user.click(screen.getByRole("button", { name: "Unlock" }));
    }
    expect(screen.getByRole("alert")).toHaveTextContent(/too many tries/i);
    await user.type(screen.getByLabelText("Staff PIN"), "1234");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    expect(screen.queryByText(/demo mode/i)).not.toBeInTheDocument();
  });
  it("unlocks with the right PIN", async () => {
    const user = userEvent.setup();
    render(<StaffPanel api={null} pin="1234" onClose={() => {}} />);
    await user.type(screen.getByLabelText("Staff PIN"), "1234");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    expect(screen.getByText(/demo mode/i)).toBeInTheDocument();
  });
  it("staff can flag printer and paper problems, and they are remembered for the next heartbeat", async () => {
    localStorage.removeItem("hairappHw");
    const user = userEvent.setup();
    render(<StaffPanel api={null} pin="1234" onClose={() => {}} />);
    await user.type(screen.getByLabelText("Staff PIN"), "1234");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    await user.click(screen.getByLabelText("Paper low"));
    await user.click(screen.getByLabelText("Printer problem"));
    expect(JSON.parse(localStorage.getItem("hairappHw")!)).toEqual({ printerOk: false, paperLow: true });
    await user.click(screen.getByLabelText("Paper low"));
    expect(JSON.parse(localStorage.getItem("hairappHw")!)).toEqual({ printerOk: false, paperLow: false });
  });
});

describe("pairing screen", () => {
  const deps = (): Deps => ({
    catalog: seedCatalog, detector: () => alwaysReady,
    camera: { start: async () => ({ getTracks: () => [] }) as unknown as MediaStream },
    provider: { generate: async () => new Blob(["p"], { type: "image/jpeg" }) },
    share: { share: async () => ({ url: "https://example.test/r/x" }) },
    printer: { print: async () => {} }, sessions: { log: () => {} },
  });
  const fakeApi = (pair: (code: string) => Promise<unknown>, enroll: () => Promise<unknown> = async () => { throw new ApiError(403, "enroll_disabled"); }) => ({ pair, enroll, heartbeat: async () => [] }) as unknown as KioskApi;

  it("asks an unpaired device for a code right away, with no PIN, and explains a bad code", async () => {
    localStorage.removeItem("hairappKiosk");
    const pair = vi.fn(async () => { throw new ApiError(404, "invalid_code"); });
    const user = userEvent.setup();
    render(<App deps={deps()} pairApi={fakeApi(pair)} />);
    const dialog = await screen.findByRole("dialog", { name: "Pair this kiosk" });
    expect(dialog).toHaveTextContent("Set up this kiosk");
    expect(screen.queryByLabelText("Staff PIN")).not.toBeInTheDocument();
    const pairBtn = screen.getByRole("button", { name: "Pair this kiosk" });
    expect(pairBtn).toBeDisabled();
    await user.type(screen.getByLabelText("Pairing code"), "kysk2468{Enter}");
    expect(pair).toHaveBeenCalledWith("KYSK2468");
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid or already used code.");
  });

  it("stays out of the way once the device is paired", () => {
    localStorage.setItem("hairappKiosk", JSON.stringify({ id: "3e409c8e-2b8c-49ee-a67b-f85eeba8441f", secret: "s", name: "Kiosk 1" }));
    render(<App deps={deps()} pairApi={fakeApi(vi.fn())} />);
    expect(screen.queryByRole("dialog", { name: "Pair this kiosk" })).not.toBeInTheDocument();
    localStorage.removeItem("hairappKiosk");
  });

  it("never asks to pair when the app runs without a server", () => {
    localStorage.removeItem("hairappKiosk");
    render(<App deps={deps()} />);
    expect(screen.queryByRole("dialog", { name: "Pair this kiosk" })).not.toBeInTheDocument();
  });

  it("sets itself up with no code when the server allows open enrollment", async () => {
    localStorage.removeItem("hairappKiosk");
    const reload = vi.fn();
    const orig = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...orig, reload } });
    const enroll = vi.fn(async () => ({ id: "3e409c8e-2b8c-49ee-a67b-f85eeba8441f", secret: "s", name: "Kiosk AB12" }));
    render(<App deps={deps()} pairApi={fakeApi(vi.fn(), enroll)} />);
    expect(screen.getByRole("dialog", { name: "Setting up" })).toBeInTheDocument();
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
    expect(JSON.parse(localStorage.getItem("hairappKiosk")!).name).toBe("Kiosk AB12");
    expect(screen.queryByLabelText("Pairing code")).not.toBeInTheDocument();
    Object.defineProperty(window, "location", { configurable: true, value: orig });
    localStorage.removeItem("hairappKiosk");
  });
});
