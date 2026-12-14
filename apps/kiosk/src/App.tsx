import { useEffect, useMemo, useState } from "react";
import { Button } from "@hairapp/ui";
import { SessionProvider, useSession, type Deps } from "./session/session";
import { useIdle } from "./session/idle";
import { I18nProvider, useT } from "./i18n";
import { DEFAULTS } from "./config/consent";
import { Welcome } from "./screens/Welcome";
import { Privacy } from "./screens/Privacy";
import { Audience } from "./screens/Audience";
import { Scan } from "./screens/Scan";
import { Gallery } from "./screens/Gallery";
import { Result } from "./screens/Result";
import { seedCatalog } from "./catalog";
import { MockProvider } from "./provider/mock";
import { browserCamera } from "./camera/types";
import { BrowserFaceCheck, alwaysReady } from "./camera/detector";
import { mockShare, browserPrinter } from "./services";
import { KioskApi, keepStorage, loadIdentity } from "./api/client";
import { ApiCatalog, ApiSessions, ApiShare, HttpProvider, noSessionLog } from "./api/adapters";
import { useFleet } from "./api/fleet";
import { PairScreen, StaffPanel } from "./components/StaffPanel";
import { OfflineBanner } from "./kiosk/KioskGuard";

const BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const kioskApi = BASE ? new KioskApi(`${BASE.replace(/\/$/, "")}/functions/v1/kiosk`) : null;

export function defaultDeps(): Deps {
  // ?detector=mock is a dev/e2e escape hatch only.
  const mock = import.meta.env.DEV && new URLSearchParams(location.search).get("detector") === "mock";
  const detector = () => (mock ? alwaysReady : new BrowserFaceCheck());
  // Paired and configured: real catalog, share links and session events. Otherwise: self-contained demo mode.
  if (kioskApi && loadIdentity()) {
    keepStorage();
    return {
      provider: import.meta.env.VITE_PREVIEW === "http" ? new HttpProvider(kioskApi) : new MockProvider(),
      catalog: new ApiCatalog(kioskApi), camera: browserCamera, detector, share: new ApiShare(kioskApi), printer: browserPrinter, sessions: new ApiSessions(kioskApi),
    };
  }
  return { provider: new MockProvider(), catalog: seedCatalog, camera: browserCamera, detector, share: mockShare, printer: browserPrinter, sessions: noSessionLog };
}

function useCountdown(active: boolean, ms: number) {
  const [left, setLeft] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    if (!active) return;
    const end = Date.now() + ms; setLeft(Math.ceil(ms / 1000));
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(id);
  }, [active, ms]);
  return left;
}

function Flow({ idleMs: idleDefault, promptMs, pairApi }: { idleMs: number; promptMs: number; pairApi: KioskApi | null }) {
  const { state, wipe, deps } = useSession();
  const [staff, setStaff] = useState(false);
  const [unpaired, setUnpaired] = useState(false);
  const [idleMs, setIdleMs] = useState(idleDefault);
  const t = useT();
  const sc = state.screen;
  const { warning, dismiss } = useIdle({
    active: sc !== "welcome", withPrompt: sc === "scan" || sc === "gallery" || sc === "result", idleMs, promptMs, onReset: wipe,
  });
  const left = useCountdown(warning, promptMs);
  // Admin Settings (idle timeout) arrive with the catalog; refreshed every time the kiosk returns to Welcome.
  useEffect(() => {
    if (sc !== "welcome") return;
    void deps.catalog.load().then(() => { const s = deps.catalog.settings?.(); if (s) setIdleMs(Math.max(15, s.idleTimeoutS) * 1000); }).catch(() => {});
  }, [sc, deps.catalog]);
  useFleet(pairApi && loadIdentity() ? pairApi : null, sc === "welcome", (ok) => setUnpaired(!ok));
  return (
    <div className="kiosk-frame" data-testid="frame" data-screen={sc}>
      <OfflineBanner text={t.offline} />
      {sc === "welcome" && pairApi && (unpaired || !loadIdentity()) && <PairScreen api={pairApi} lost={unpaired} />}
      {sc === "welcome" && <Welcome onStaff={() => setStaff(true)} />}
      {sc === "privacy" && <Privacy />}
      {sc === "audience" && <Audience />}
      {sc === "scan" && <Scan />}
      {sc === "gallery" && <Gallery />}
      {sc === "result" && <Result />}
      {staff && sc === "welcome" && <StaffPanel api={kioskApi} pin={import.meta.env.VITE_STAFF_PIN as string | undefined} onClose={() => setStaff(false)} />}
      {warning && (
        <div className="k-modal" role="alertdialog" aria-modal="true" aria-label={t.idle.title}>
          <div className="k-modal-card"><h2>{t.idle.title}</h2><p className="lead">{t.idle.body(left)}</p>
            <Button onClick={dismiss}>{t.idle.stay}</Button></div>
        </div>
      )}
    </div>
  );
}

function Shell(props: { idleMs: number; promptMs: number; pairApi: KioskApi | null }) {
  const { state } = useSession();
  return <I18nProvider lang={state.lang}><Flow {...props} /></I18nProvider>;
}

export function App({ deps, idleMs = DEFAULTS.idleMs, promptMs = DEFAULTS.promptMs, pairApi }: { deps?: Deps; idleMs?: number; promptMs?: number; pairApi?: KioskApi | null }) {
  const d = useMemo(() => deps ?? defaultDeps(), [deps]);
  // Injected deps (tests, demos) never ask to pair; a real build with a server does, until it is paired.
  return <SessionProvider deps={d}><Shell idleMs={idleMs} promptMs={promptMs} pairApi={deps ? pairApi ?? null : kioskApi} /></SessionProvider>;
}
