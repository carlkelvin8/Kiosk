/**
 * Self-healing for unattended kiosks. The page reloads itself (only while nobody is using it) when:
 *  - it keeps throwing errors,
 *  - the internet comes back after an outage,
 *  - a new version was deployed,
 *  - once a night, to clear memory and pick up settings.
 * A reload never interrupts a customer: it waits until the kiosk is back on the Welcome screen.
 */
export const RECOVERY = {
  errorBurst: 5, // this many errors…
  errorWindowMs: 60_000, // …within this window means the app is unhealthy
  offlineReloadMs: 20_000, // offline at least this long: reload once back online
  versionCheckMs: 10 * 60_000,
  nightlyHour: 3, // local time
  idleCheckMs: 5_000,
};

export interface RecoveryOptions {
  /** True when nobody is using the kiosk (Welcome screen, no dialog open). */
  isIdle?: () => boolean;
  reload?: () => void;
  now?: () => number;
  /** Fetches the live index.html to see whether a new build was deployed. */
  fetchIndex?: () => Promise<string>;
  win?: Window;
}

export const kioskIdle = (doc: Document = document) =>
  !!doc.querySelector('.kiosk-frame[data-screen="welcome"]') && !doc.querySelector(".k-modal");

/** The hashed main script of a Vite build, e.g. "/assets/index-AbC123.js". */
export function mainScript(html: string): string | null {
  return /<script[^>]+src="([^"]*\/assets\/index-[^"]+\.js)"/.exec(html)?.[1] ?? null;
}

export function installRecovery(opts: RecoveryOptions = {}): { stop(): void; reasons(): string[] } {
  const win = opts.win ?? window;
  const now = opts.now ?? Date.now;
  const isIdle = opts.isIdle ?? (() => kioskIdle(win.document));
  const reload = opts.reload ?? (() => win.location.reload());
  const fetchIndex = opts.fetchIndex ?? (() => fetch(win.location.pathname, { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")));
  const pending = new Set<string>();
  const errors: number[] = [];
  let offlineSince: number | null = win.navigator.onLine === false ? now() : null;
  const startedAt = now();
  const loaded = mainScript(win.document.documentElement.outerHTML);
  const timers: Array<ReturnType<typeof setInterval>> = [];
  const offs: Array<() => void> = [];
  const on = (t: string, f: EventListener) => { win.addEventListener(t, f); offs.push(() => win.removeEventListener(t, f)); };

  const want = (why: string) => { pending.add(why); tryReload(); };
  let reloading = false;
  const tryReload = () => { if (!reloading && pending.size && isIdle() && win.navigator.onLine !== false) { reloading = true; reload(); } };

  const onError = () => {
    const t = now(); errors.push(t);
    while (errors.length && t - errors[0] > RECOVERY.errorWindowMs) errors.shift();
    if (errors.length >= RECOVERY.errorBurst) want("errors");
  };
  on("error", onError);
  on("unhandledrejection", onError);
  on("offline", () => { offlineSince ??= now(); });
  on("online", () => {
    if (offlineSince !== null && now() - offlineSince >= RECOVERY.offlineReloadMs) want("back-online");
    offlineSince = null;
  });

  timers.push(setInterval(() => {
    // Nightly: in the reload hour, unless this page itself was loaded within the last hour (no reload loop).
    if (new Date(now()).getHours() === RECOVERY.nightlyHour && now() - startedAt > 60 * 60_000) want("nightly");
    tryReload();
  }, RECOVERY.idleCheckMs));

  if (loaded) {
    timers.push(setInterval(() => {
      if (win.navigator.onLine === false) return;
      fetchIndex().then((html) => { const live = mainScript(html); if (live && live !== loaded) want("new-version"); }).catch(() => {});
    }, RECOVERY.versionCheckMs));
  }

  return {
    stop: () => { timers.forEach(clearInterval); offs.forEach((f) => f()); },
    reasons: () => [...pending],
  };
}
