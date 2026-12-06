import { useMemo } from "react";
import { Button } from "@hairapp/ui";
import { SessionProvider, useSession, type Deps } from "./session/session";
import { useIdle } from "./session/idle";
import { I18nProvider, useT } from "./i18n";
import { DEFAULTS } from "./config/consent";
import { Welcome } from "./screens/Welcome";
import { Privacy } from "./screens/Privacy";
import { Scan } from "./screens/Scan";
import { Gallery } from "./screens/Gallery";
import { Result } from "./screens/Result";
import { seedCatalog } from "./catalog";
import { MockProvider } from "./provider/mock";
import { browserCamera } from "./camera/types";
import { BrowserFaceCheck, alwaysReady } from "./camera/detector";
import { mockShare, browserPrinter } from "./services";

export function defaultDeps(): Deps {
  // ?detector=mock is a dev/e2e escape hatch only.
  const mock = import.meta.env.DEV && new URLSearchParams(location.search).get("detector") === "mock";
  return { provider: new MockProvider(), catalog: seedCatalog, camera: browserCamera, detector: () => (mock ? alwaysReady : new BrowserFaceCheck()), share: mockShare, printer: browserPrinter };
}

function Flow({ idleMs, promptMs }: { idleMs: number; promptMs: number }) {
  const { state, wipe } = useSession();
  const t = useT();
  const sc = state.screen;
  const { warning, dismiss } = useIdle({
    active: sc !== "welcome", withPrompt: sc === "scan" || sc === "gallery" || sc === "result", idleMs, promptMs, onReset: wipe,
  });
  return (
    <div className="kiosk-frame" data-testid="frame" data-screen={sc}>
      {sc === "welcome" && <Welcome />}
      {sc === "privacy" && <Privacy />}
      {sc === "scan" && <Scan />}
      {sc === "gallery" && <Gallery />}
      {sc === "result" && <Result />}
      {warning && (
        <div className="k-modal" role="alertdialog" aria-modal="true" aria-label={t.idle.title}>
          <div className="k-modal-card"><h2>{t.idle.title}</h2><p className="lead">{t.idle.body}</p>
            <Button onClick={dismiss}>{t.idle.stay}</Button></div>
        </div>
      )}
    </div>
  );
}

function Shell(props: { idleMs: number; promptMs: number }) {
  const { state } = useSession();
  return <I18nProvider lang={state.lang}><Flow {...props} /></I18nProvider>;
}

export function App({ deps, idleMs = DEFAULTS.idleMs, promptMs = DEFAULTS.promptMs }: { deps?: Deps; idleMs?: number; promptMs?: number }) {
  const d = useMemo(() => deps ?? defaultDeps(), [deps]);
  return <SessionProvider deps={d}><Shell idleMs={idleMs} promptMs={promptMs} /></SessionProvider>;
}
