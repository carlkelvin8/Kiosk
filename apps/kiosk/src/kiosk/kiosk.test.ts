import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installRecovery, kioskIdle, mainScript, RECOVERY } from "./recovery";
import { installLockdown } from "./lockdown";

describe("recovery", () => {
  let now = 0; let idle = true; let reload: ReturnType<typeof vi.fn>; let stop: () => void;
  const start = (extra = {}) => {
    reload = vi.fn();
    stop = installRecovery({ now: () => now, isIdle: () => idle, reload, fetchIndex: async () => "", ...extra }).stop;
  };
  beforeEach(() => { vi.useFakeTimers(); now = new Date(2026, 11, 7, 12, 0).getTime(); idle = true; });
  afterEach(() => { stop?.(); vi.useRealTimers(); });

  it("reloads after a burst of errors, but only once nobody is using the kiosk", () => {
    idle = false; start();
    for (let i = 0; i < RECOVERY.errorBurst; i++) window.dispatchEvent(new Event("error"));
    expect(reload).not.toHaveBeenCalled();
    idle = true; vi.advanceTimersByTime(RECOVERY.idleCheckMs);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("ignores a few scattered errors", () => {
    start();
    for (let i = 0; i < RECOVERY.errorBurst; i++) { window.dispatchEvent(new Event("error")); now += RECOVERY.errorWindowMs; }
    vi.advanceTimersByTime(RECOVERY.idleCheckMs);
    expect(reload).not.toHaveBeenCalled();
  });
  it("reloads when the internet comes back after a real outage, not after a blip", () => {
    start();
    window.dispatchEvent(new Event("offline")); now += 2_000; window.dispatchEvent(new Event("online"));
    expect(reload).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("offline")); now += RECOVERY.offlineReloadMs; window.dispatchEvent(new Event("online"));
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("reloads once a night in the reload hour, never in a loop right after loading", () => {
    now = new Date(2026, 11, 7, 3, 10).getTime(); start();
    vi.advanceTimersByTime(RECOVERY.idleCheckMs);
    expect(reload).not.toHaveBeenCalled(); // this page was just loaded at 3:10
    stop(); now = new Date(2026, 11, 7, 1, 0).getTime(); start();
    now = new Date(2026, 11, 7, 3, 0).getTime(); vi.advanceTimersByTime(RECOVERY.idleCheckMs);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("finds the main script of a build and the Welcome screen", () => {
    expect(mainScript('<script type="module" crossorigin src="/assets/index-Ab12.js"></script>')).toBe("/assets/index-Ab12.js");
    expect(mainScript("<p>none</p>")).toBeNull();
    document.body.innerHTML = '<div class="kiosk-frame" data-screen="welcome"></div>';
    expect(kioskIdle()).toBe(true);
    document.body.innerHTML = '<div class="kiosk-frame" data-screen="welcome"><div class="k-modal"></div></div>';
    expect(kioskIdle()).toBe(false);
    document.body.innerHTML = '<div class="kiosk-frame" data-screen="scan"></div>';
    expect(kioskIdle()).toBe(false);
    document.body.innerHTML = "";
  });
});

describe("lockdown", () => {
  let off: () => void;
  afterEach(() => off?.());
  const fire = (e: Event) => { window.dispatchEvent(e); return e.defaultPrevented; };

  it("blocks the long-press menu, reload and back shortcuts, and pinch zoom", () => {
    off = installLockdown();
    expect(fire(new MouseEvent("contextmenu", { cancelable: true }))).toBe(true);
    expect(fire(new KeyboardEvent("keydown", { key: "F5", cancelable: true }))).toBe(true);
    expect(fire(new KeyboardEvent("keydown", { key: "r", ctrlKey: true, cancelable: true }))).toBe(true);
    expect(fire(new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, cancelable: true }))).toBe(true);
    expect(fire(new KeyboardEvent("keydown", { key: "a", cancelable: true }))).toBe(false);
    const pinch = new Event("touchmove", { cancelable: true }); Object.defineProperty(pinch, "touches", { value: [{}, {}] });
    expect(fire(pinch)).toBe(true);
  });
  it("still lets staff type and delete in a text field", () => {
    off = installLockdown();
    const input = document.createElement("input"); document.body.append(input);
    const e = new KeyboardEvent("keydown", { key: "Backspace", cancelable: true, bubbles: true });
    input.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    input.remove();
  });
  it("undoes itself", () => {
    installLockdown()();
    expect(fire(new MouseEvent("contextmenu", { cancelable: true }))).toBe(false);
  });
});
