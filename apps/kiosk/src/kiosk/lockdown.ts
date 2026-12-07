/**
 * Kiosk lockdown inside the page: keeps customers in the app on any browser.
 * A kiosk browser (Fully Kiosk Browser, see docs/kiosk-setup.md) locks the device itself;
 * this is the second layer for when it is missing or misconfigured.
 */
type WakeLockSentinel = { release(): Promise<void>; addEventListener?: (t: "release", f: () => void) => void };
type WakeNav = Navigator & { wakeLock?: { request(type: "screen"): Promise<WakeLockSentinel> } };

const BLOCKED_KEYS = new Set(["F5", "F11", "F12", "BrowserBack", "BrowserForward", "BrowserHome", "BrowserRefresh"]);

export function installLockdown(win: Window = window): () => void {
  const doc = win.document;
  const offs: Array<() => void> = [];
  const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
    win.addEventListener(t, f as EventListener, opts); offs.push(() => win.removeEventListener(t, f as EventListener, opts));
  };
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

  // No long-press menu, no dragging images or links out, no text selection callouts.
  on("contextmenu", (e) => e.preventDefault());
  on("dragstart", (e) => e.preventDefault());
  on("selectstart", (e) => { if (!typing(e.target)) e.preventDefault(); });
  // No pinch zoom (two fingers) and no ctrl+wheel zoom.
  on("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  on("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  win.addEventListener("gesturestart", prevent, { passive: false }); offs.push(() => win.removeEventListener("gesturestart", prevent));
  // No reload, devtools, back, print-dialog or zoom shortcuts from a keyboard plugged into the kiosk.
  on("keydown", (e) => {
    const k = e.key; const mod = e.ctrlKey || e.metaKey;
    if (BLOCKED_KEYS.has(k) || (e.altKey && (k === "ArrowLeft" || k === "ArrowRight" || k === "Home")) ||
      (mod && /^[rRpPsSoOuUjJiI+=\-0]$/.test(k)) || (k === "Backspace" && !typing(e.target))) e.preventDefault();
  });

  // Back button / back gesture: stay on the page.
  try {
    win.history.pushState({ kiosk: true }, "", win.location.href);
    on("popstate", () => win.history.pushState({ kiosk: true }, "", win.location.href));
  } catch { /* sandboxed */ }

  // Full screen on the first touch (browsers only allow it from a user gesture), and again if it was left.
  const full = () => {
    if (doc.fullscreenElement || !doc.documentElement.requestFullscreen || !doc.fullscreenEnabled) return;
    void doc.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
  };
  on("pointerdown", full);

  // Keep the screen awake; the lock drops when the page is hidden, so take it again on return.
  let lock: WakeLockSentinel | null = null;
  const wake = () => {
    const wl = (win.navigator as WakeNav).wakeLock;
    if (!wl || doc.visibilityState !== "visible" || lock) return;
    wl.request("screen").then((l) => { lock = l; l.addEventListener?.("release", () => { lock = null; }); }).catch(() => {});
  };
  wake();
  const vis = () => wake();
  doc.addEventListener("visibilitychange", vis); offs.push(() => doc.removeEventListener("visibilitychange", vis));
  on("pointerdown", wake);

  return () => { offs.forEach((f) => f()); void lock?.release().catch(() => {}); };
}

function prevent(e: Event) { e.preventDefault(); }
