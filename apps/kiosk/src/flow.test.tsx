import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { DEFAULTS } from "./config/consent";
import { seedCatalog, SEED_STYLES } from "./catalog";
import { alwaysReady } from "./camera/detector";
import type { Deps } from "./session/session";

const created = new Set<string>(); const revoked = new Set<string>();
let n = 0;
const stop = vi.fn();
const log = vi.fn();

function makeDeps(): Deps {
  return {
    catalog: seedCatalog, detector: () => alwaysReady,
    camera: { start: async () => ({ getTracks: () => [{ stop }] }) as unknown as MediaStream },
    provider: { generate: async () => new Blob(["preview"], { type: "image/jpeg" }) },
    share: { share: async () => ({ url: "https://example.test/r/abc" }) },
    printer: { print: async () => {} }, sessions: { log },
  };
}

beforeEach(() => {
  created.clear(); revoked.clear(); stop.mockClear(); log.mockClear(); n = 0;
  URL.createObjectURL = () => { const u = `blob:test/${++n}`; created.add(u); return u; };
  URL.revokeObjectURL = (u: string) => { revoked.add(u); };
  HTMLCanvasElement.prototype.getContext = (() => ({ translate() {}, scale() {}, drawImage() {} })) as never;
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) { cb(new Blob(["photo"], { type: "image/jpeg" })); };
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  DEFAULTS.scanReadyFallbackMs = 0; DEFAULTS.countdownSteps = 0; // jsdom has no video frames; use the fallback path
});

async function toResult() {
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: /Touch to start/ }));
  await u.click(screen.getByRole("button", { name: "I agree, continue" }));
  await u.click(screen.getByRole("button", { name: "Show all styles" }));
  const shutter = await screen.findByRole("button", { name: "Capture photo" });
  await waitFor(() => expect(shutter).toBeEnabled());
  await u.click(shutter);
  await u.click(await screen.findByRole("button", { name: "Filters" }));
  await u.click(screen.getByRole("button", { name: "Medium" }));
  await u.click(screen.getByRole("button", { name: "Layered bob" }));
  await u.click(screen.getByRole("button", { name: "Brown-red" }));
  await u.click(screen.getByRole("button", { name: "Brown-red 6-45" }));
  await u.click(screen.getByRole("button", { name: "See Layered bob" }));
  await screen.findByRole("slider", { name: /Compare/ }, { timeout: 3000 });
  return u;
}

describe("kiosk flow", () => {
  it("runs welcome to result with the chosen style and color", async () => {
    render(<App deps={makeDeps()} />);
    await toResult();
    expect(screen.getAllByText("Layered bob").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Brown-red 6-45").length).toBeGreaterThan(0);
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
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    expect(screen.getByRole("heading", { name: /Face the/ })).toBeInTheDocument();
  }, 15000);

  it("Delete my photo now asks first, and keeping the photo changes nothing", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Delete my photo now" }));
    expect(screen.getByRole("alertdialog", { name: "Delete your photo?" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Keep my photo" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /Compare/ })).toBeInTheDocument();
  });

  it("Delete my photo now wipes after confirming", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Delete my photo now" }));
    await u.click(screen.getByRole("button", { name: "Yes, delete it" }));
    expect(screen.getByRole("heading", { name: /Try it before/ })).toBeInTheDocument();
    expect([...created].every((x) => revoked.has(x))).toBe(true);
  });

  it("the phone QR does not pop up again after Try another style", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: /phone/i }));
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Close" }));
    await u.click(screen.getByRole("button", { name: "Try another style" }));
    await u.click(await screen.findByRole("button", { name: /^See / }));
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Start over asks first, and only wipes after confirming", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Start over" }));
    await u.click(screen.getByRole("button", { name: "Stay here" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /Compare/ })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Start over" }));
    await u.click(screen.getByRole("button", { name: "Yes, start over" }));
    expect(screen.getByRole("heading", { name: /Try it before/ })).toBeInTheDocument();
    expect([...created].every((x) => revoked.has(x))).toBe(true);
  });
});

describe("usability and regressions", () => {
  it("starts the camera exactly once per visit to Scan", async () => {
    const deps = makeDeps(); const start = vi.spyOn(deps.camera, "start");
    render(<App deps={deps} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    await screen.findByRole("button", { name: "Capture photo" });
    await new Promise((r) => setTimeout(r, 400)); // let detector ticks and state changes settle
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("camera denied shows a friendly message and Try again recovers", async () => {
    const deps = makeDeps(); let fail = true;
    deps.camera = { start: async () => { if (fail) throw Object.assign(new Error("denied"), { name: "NotReadableError" }); return { getTracks: () => [{ stop }] } as unknown as MediaStream; } };
    render(<App deps={deps} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/camera is busy/i);
    expect(screen.getByTestId("cam-error")).toHaveTextContent("Code: NotReadableError");
    fail = false;
    await u.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Capture photo" })).toBeEnabled());
  });

  it("countdown delays the shot", async () => {
    DEFAULTS.countdownSteps = 2; DEFAULTS.countdownStepMs = 60;
    render(<App deps={makeDeps()} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    const shutter = await screen.findByRole("button", { name: "Capture photo" });
    await waitFor(() => expect(shutter).toBeEnabled());
    await u.click(shutter);
    expect(screen.getByRole("heading", { name: /Face the/ })).toBeInTheDocument(); // not captured yet
    await screen.findByRole("heading", { name: /Choose your/ });
    DEFAULTS.countdownStepMs = 800;
  });

  it("Try another style returns to the gallery with the photo kept, then a new style makes a new preview", async () => {
    const deps = makeDeps(); const gen = vi.spyOn(deps.provider, "generate");
    render(<App deps={deps} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Try another style" }));
    expect(await screen.findByRole("heading", { name: /Choose your/ })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Filters" }));
    await u.click(screen.getByRole("button", { name: "Short" }));
    await u.click(screen.getByRole("button", { name: "Side part" }));
    await u.click(screen.getByRole("button", { name: "See Side part" }));
    await screen.findByRole("slider", { name: /Compare/ }, { timeout: 3000 });
    expect(gen.mock.calls.at(-1)?.[0].styleId).toBe("side-part");
  });

  it("Retake goes back to the camera and frees the old photo", async () => {
    const deps = makeDeps(); const start = vi.spyOn(deps.camera, "start");
    render(<App deps={deps} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    const shutter = await screen.findByRole("button", { name: "Capture photo" });
    await waitFor(() => expect(shutter).toBeEnabled());
    await u.click(shutter);
    await u.click(await screen.findByRole("button", { name: "Retake" }));
    expect(await screen.findByRole("heading", { name: /Face the/ })).toBeInTheDocument();
    expect(start).toHaveBeenCalledTimes(2);
    expect(revoked.size).toBeGreaterThan(0);
  });

  it("a slow, stale preview never overwrites a newer one", async () => {
    const deps = makeDeps();
    const seen: string[] = [];
    deps.provider = { generate: async ({ styleId }) => { await new Promise((r) => setTimeout(r, styleId === "textured-crop" ? 1800 : 50)); seen.push(styleId); return new Blob([styleId]); } };
    render(<App deps={deps} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    const shutter = await screen.findByRole("button", { name: "Capture photo" });
    await waitFor(() => expect(shutter).toBeEnabled());
    await u.click(shutter);
    await screen.findByRole("heading", { name: /Choose your/ });
    await new Promise((r) => setTimeout(r, 850)); // slow request for the default style is now in flight
    await u.click(screen.getByRole("button", { name: "Side part" }));
    await u.click(screen.getByRole("button", { name: "See Side part" }));
    await screen.findByRole("slider", { name: /Compare/ }, { timeout: 3000 });
    await new Promise((r) => setTimeout(r, 1800)); // slow one finishes late
    expect(screen.getByRole("slider", { name: /Compare/ })).toBeInTheDocument();
    expect(seen.at(-1)).toBe("textured-crop"); // it did finish late...
    // ...but the screen still shows the preview for "Side part": status stayed ready and no loading overlay returned
    expect(screen.queryByText("Fitting your new look…")).not.toBeInTheDocument();
  }, 15000);

  it("failed preview offers a retry that succeeds", async () => {
    const deps = makeDeps(); let fail = true;
    deps.provider = { generate: async () => { if (fail) throw new Error("boom"); return new Blob(["ok"]); } };
    render(<App deps={deps} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    const shutter = await screen.findByRole("button", { name: "Capture photo" });
    await waitFor(() => expect(shutter).toBeEnabled());
    await u.click(shutter);
    await u.click(await screen.findByRole("button", { name: /^See / }));
    const again = await screen.findByRole("button", { name: "Try again" }, { timeout: 3000 });
    fail = false;
    await u.click(again);
    await screen.findByRole("slider", { name: /Compare/ }, { timeout: 3000 });
  });
});

describe("anonymous session events", () => {
  it("logs one event on wipe with only whitelisted fields, never an image", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Print" }));
    await u.click(screen.getByRole("button", { name: "Delete my photo now" }));
    await u.click(screen.getByRole("button", { name: "Yes, delete it" }));
    expect(log).toHaveBeenCalledTimes(1);
    const e = log.mock.calls[0][0];
    expect(Object.keys(e).sort()).toEqual(["colorHex", "endedAt", "printed", "sentToPhone", "startedAt", "styleId"]);
    expect(e).toMatchObject({ styleId: "layered-bob", colorHex: "#440706", printed: true, sentToPhone: false });
    expect(JSON.stringify(e)).not.toMatch(/blob:|data:image/);
    expect(Date.parse(e.endedAt)).toBeGreaterThanOrEqual(Date.parse(e.startedAt));
  });
  it("does not log when the customer declines consent", async () => {
    render(<App deps={makeDeps()} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "No thanks, go back" }));
    expect(log).not.toHaveBeenCalled();
  });
  it("logs when an abandoned session is wiped by idle", async () => {
    render(<App deps={makeDeps()} idleMs={400} promptMs={100} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    await u.click(screen.getByRole("button", { name: "Show all styles" }));
    await waitFor(() => expect(log).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(log.mock.calls[0][0].styleId).toBeNull();
  });

  it("asks men or women before the camera and preselects from that list", async () => {
    const deps = makeDeps();
    const generate = vi.fn(deps.provider.generate);
    deps.provider = { generate };
    render(<App deps={deps} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    await u.click(screen.getByRole("button", { name: "I agree, continue" }));
    expect(screen.queryByRole("button", { name: "Capture photo" })).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Women" }));
    const shutter = await screen.findByRole("button", { name: "Capture photo" });
    await waitFor(() => expect(shutter).toBeEnabled());
    await u.click(shutter);
    expect(await screen.findByRole("button", { name: "See Layered bob" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Women" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(generate.mock.calls[0][0]).toMatchObject({ styleId: "layered-bob" });
  });

  it("shows men's or women's styles, with unisex in both, and moves the selection with it", async () => {
    render(<App deps={makeDeps()} />);
    const u = await toResult(); // Layered bob (women) is selected
    await u.click(screen.getByRole("button", { name: "Try another style" }));
    await screen.findByRole("heading", { name: /Choose your/ });
    await u.click(screen.getByRole("button", { name: "Men" }));
    expect(screen.getByRole("button", { name: "Taper fade" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mullet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Layered bob" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "See Textured crop" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Women" }));
    expect(screen.getByRole("button", { name: "See Layered bob" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Taper fade" })).not.toBeInTheDocument();
  });

  it("filters the gallery by length and texture and explains empty results", async () => {
    // The full catalog has every length and texture, so leave out medium coily styles to reach "no match".
    render(<App deps={{ ...makeDeps(), catalog: { load: async () => SEED_STYLES.filter((x) => !(x.length === "medium" && x.texture === "coily")) } }} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: "Try another style" }));
    await screen.findByRole("heading", { name: /Choose your/ });
    expect(screen.getByRole("button", { name: "Pixie cut" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Long" })).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Filters" }));
    await u.click(screen.getByRole("button", { name: "Long" }));
    expect(screen.getByRole("button", { name: "Long layers" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pixie cut" })).not.toBeInTheDocument();
    // the chosen style was filtered away, so the button moves to one that is on screen
    expect(screen.queryByRole("button", { name: "See Layered bob" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^See / })).toBeEnabled();
    await u.click(screen.getByRole("button", { name: "Coily" }));
    expect(screen.getByRole("button", { name: "Box braids" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Medium" }));
    expect(screen.getByText(/No styles match/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Medium" })); // already selected: stays
    await u.click(screen.getAllByRole("button", { name: "Any" })[0]);
    expect(screen.getByRole("button", { name: "Shaved sides" })).toBeInTheDocument();
  });

  it("a phone link that finishes uploading after the customer left never reaches the next customer", async () => {
    let release!: (v: { url: string }) => void;
    const deps = makeDeps();
    deps.share = { share: () => new Promise((r) => { release = r; }) };
    render(<App deps={deps} />);
    const u = await toResult();
    await u.click(screen.getByRole("button", { name: /phone/i }));
    await u.click(screen.getByRole("button", { name: /Start over/i }));
    await u.click(screen.getByRole("button", { name: "Yes, start over" }));
    release({ url: "https://example.test/CUSTOMER1" });
    await new Promise((r) => setTimeout(r, 50));
    await toResult();
    await u.click(screen.getByRole("button", { name: /Start over/i }));
    await u.click(screen.getByRole("button", { name: "Yes, start over" }));
    expect(log.mock.calls.at(-1)?.[0].sentToPhone).toBe(false);
  });
});

describe("privacy notice (RA 10173)", () => {
  it("shows the full notice with the DPO contact, the AI provider and the NPC, then closes", async () => {
    const u = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await u.click(screen.getByRole("button", { name: /Touch to start/ }));
    expect(screen.getByText(/you consent to the processing/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Read the full privacy notice" }));
    const dialog = screen.getByRole("dialog", { name: "Privacy notice" });
    expect(dialog).toHaveTextContent("Republic Act No. 10173");
    expect(dialog).toHaveTextContent("ajt9222@gmail.com");
    expect(dialog).toHaveTextContent("OpenAI (United States)");
    expect(dialog).toHaveTextContent("National Privacy Commission");
    await u.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Privacy notice" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I agree, continue" })).toBeInTheDocument();
  });
});
