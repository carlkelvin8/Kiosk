import { useEffect, useRef, useState } from "react";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { DEFAULTS } from "../config/consent";
import type { FrameReport } from "../camera/types";
import { Headline, Screen, StepHeader } from "../components/common";
import { Icon } from "@hairapp/ui";

const CHECK = <svg className="hx-icon k-chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>;

export function Scan() {
  const { deps, attachStream, capture, go } = useSession();
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "denied">("starting");
  const [rep, setRep] = useState<FrameReport>({ face: false, light: false, still: false });
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    let dead = false; let stream: MediaStream | null = null;
    deps.camera.start().then((s) => {
      if (dead) { s.getTracks().forEach((x) => x.stop()); return; }
      stream = s; attachStream(s);
      if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => {}); }
      setStatus("live");
    }).catch(() => !dead && setStatus("denied"));
    const fb = setTimeout(() => setFallback(true), DEFAULTS.scanReadyFallbackMs);
    return () => { dead = true; clearTimeout(fb); stream?.getTracks().forEach((x) => x.stop()); attachStream(null); };
  }, [deps.camera, attachStream]);

  useEffect(() => {
    if (status !== "live") return;
    const det = deps.detector();
    let busy = false;
    const iv = setInterval(async () => {
      if (busy || !video.current || video.current.readyState < 2) return;
      busy = true;
      try { setRep(await det.analyze({ video: video.current })); } catch { /* keep last */ } finally { busy = false; }
    }, 200);
    return () => clearInterval(iv);
  }, [status, deps]);

  const ready = rep.face && rep.light && rep.still;
  const canCapture = status === "live" && (ready || fallback);

  const snap = () => {
    const v = video.current; if (!v) return;
    const size = Math.min(v.videoWidth || 720, v.videoHeight || 720);
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    const g = c.getContext("2d")!;
    g.translate(size, 0); g.scale(-1, 1); // match the mirrored preview the customer saw
    g.drawImage(v, ((v.videoWidth || size) - size) / 2, ((v.videoHeight || size) - size) / 2, size, size, 0, 0, size, size);
    c.toBlob((b) => b && capture(b), "image/jpeg", 0.92);
  };

  const chip = (ok: boolean, label: string, id: string) => (
    <span className="k-status" data-ok={ok} data-testid={`chip-${id}`}>{ok ? CHECK : <i className="k-dot" />}{label}</span>
  );

  return (
    <Screen name="scan">
      <StepHeader step={2} name={t.stepNames.scan} />
      <Headline a={t.scan.h1} b={t.scan.h2} size={72} />
      <p className="lead" style={{ fontSize: "2.8rem" }}>{t.scan.hint}</p>
      <div className="k-cam">
        <video ref={video} className="k-video" playsInline muted aria-hidden="true" />
        <i className="k-face" /><i className="k-br k-tl k-s" /><i className="k-br k-tr k-s" /><i className="k-br k-bl k-s" /><i className="k-br k-brr k-s" />
        {status === "live" && <i className="k-scanline" />}
        {status !== "live" && <p className="k-cam-msg" role="status">{status === "denied" ? t.scan.denied : t.scan.starting}</p>}
        <div className="k-chips">{chip(rep.face, t.scan.face, "face")}{chip(rep.light, t.scan.light, "light")}{chip(rep.still, t.scan.still, "still")}</div>
      </div>
      <div className="k-capture">
        <button type="button" className="k-shutter" aria-label={t.scan.captureLabel} disabled={!canCapture} onClick={snap}><span /></button>
        <span className="k-cap-label">{t.scan.capture}</span>
        <button type="button" className="k-back" onClick={() => go("privacy")}><Icon name="arrow" />{t.scan.back}</button>
      </div>
    </Screen>
  );
}
