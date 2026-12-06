import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEFAULTS } from "./config/consent";
import { seedCatalog } from "./catalog";
import { alwaysReady } from "./camera/detector";
import type { Deps } from "./session/session";

const created = new Set<string>(); const revoked = new Set<string>();
let n = 0;
const stop = vi.fn();

function makeDeps(): Deps {
  return {
    catalog: seedCatalog, detector: () => alwaysReady,
    camera: { start: async () => ({ getTracks: () => [{ stop }] }) as unknown as MediaStream },
    provider: { generate: async () => new Blob(["preview"], { type: "image/jpeg" }) },
    share: { share: async () => ({ url: "https://example.test/r/abc" }) },
    printer: { print: async () => {} },
  };
}

beforeEach(() => {
  created.clear(); revoked.clear(); stop.mockClear(); n = 0;
  URL.createObjectURL = () => { const u = `blob:test/${++n}`; created.add(u); return u; };
  URL.revokeObjectURL = (u: string) => { revoked.add(u); };
  HTMLCanvasElement.prototype.getContext = (() => ({ translate() {}, scale() {}, drawImage() {} })) as never;
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) { cb(new Blob(["photo"], { type: "image/jpeg" })); };
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  DEFAULTS.scanReadyFallbackMs = 0; // jsdom has no video frames; use the fallback path
});

async function toResult() {
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: /Touch to start/ }));
  await u.click(screen.getByRole("button", { name: "I agree, continue" }));
  const shutter = await screen.findByRole("button", { name: "Capture photo" });
  await waitFor(() => expect(shutter).toBeEnabled());
  await u.click(shutter);
  await u.click(await screen.findByRole("tab", { name: "Women" }));
  await u.click(screen.getByRole("button", { name: "Layered bob" }));
  await u.click(screen.getByRole("button", { name: "Burgundy" }));
  await u.click(screen.getByRole("button", { name: "See Layered bob" }));
  await screen.findByRole("slider", { name: /Compare/ }, { timeout: 3000 });
  return u;
}

describe("kiosk flow", () => {
  it("runs welcome to result with the chosen style and color", async () => {
    render(<App deps={makeDeps()} />);
    await toResult();
    expect(screen.getAllByText("Layered bob").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Burgundy").length).toBeGreaterThan(0);
  });

  it("requires consent: camera is never started on the Privacy screen", async () => {
    const deps = makeDeps(); const start = vi.spyOn(deps.camera, "start");
    render(<App deps={deps} />);
    await userEvent.click(screen.getByRole("button", { name: /Touch to start/ }));
    await userEvent.click(screen.getByRole("button", { name: "No thanks, go back" }));
    expect(start).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: /Try it before/ })).toBeInTheDocument();
  });

  it("switches language and the html lang attribute", async () => {
    render(<App deps={makeDeps()} />);
    await userEvent.click(screen.getByRole("button", { name: "FIL" }));
    expect(document.documentElement.lang).toBe("fil");
    expect(screen.getByText(/bago gupitin/)).toBeInTheDocument();
  });

  it("idle reset wipes the session and leaves nothing in storage", async () => {
    render(<App deps={makeDeps()} idleMs={1500} promptMs={700} />);
    await toResult();
    expect(created.size).toBeGreaterThanOrEqual(2); // photo + preview

    await screen.findByRole("alertdialog", {}, { timeout: 2000 }); // "Still there?"
    await screen.findByRole("heading", { name: /Try it before/ }, { timeout: 2500 });

    expect(stop).toHaveBeenCalled(); // camera released
    expect([...created].every((u) => revoked.has(u))).toBe(true); // every object URL revoked
    expect(Object.keys(localStorage).filter((k) => k !== "hairappTheme")).toEqual([]);
    expect(sessionStorage.length).toBe(0);
    // jsdom has no IndexedDB; in a real browser also assert it is empty. The app never opens one.
    expect(typeof indexedDB === "undefined" || (await indexedDB.databases()).length === 0).toBe(true);

    // a new customer starts clean: no previous style or photo
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    expect(screen.getByRole("heading", { name: /Face the/ })).toBeInTheDocument();
  }, 15000);

  it("Delete my photo now wipes immediately", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Delete my photo now" }));
    expect(screen.getByRole("heading", { name: /Try it before/ })).toBeInTheDocument();
    expect([...created].every((x) => revoked.has(x))).toBe(true);
  });
});
