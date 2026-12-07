import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { DEFAULTS } from "../config/consent";
import type { FrameReport } from "../camera/types";
import { Headline, Screen, StepHeader } from "../components/common";

const CHECK = <svg className="hx-icon k-chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>;

export function Scan() {
  const { deps, attachStream, capture, go } = useSession();
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "denied">("starting");
  const [camErr, setCamErr] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [rep, setRep] = useState<FrameReport>({ face: false, light: false, still: false });
  const [fallback, setFallback] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);

  // Start the camera. Re-runs on "Try again". Stops the stream on leave.
  useEffect(() => {
    let dead = false; let stream: MediaStream | null = null;
    setStatus("starting"); setCount(null); setFallback(false); setCamErr("");
    deps.camera.start().then((s) => {
      if (dead) { s.getTracks().forEach((x) => x.stop()); return; }
      stream = s; attachStream(s);
      // Camera unplugged or permission revoked mid-session: show the friendly message, not a frozen frame.
      s.getTracks().forEach((tr) => tr.addEventListener?.("ended", () => !dead && setStatus("denied")));
      if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => {}); }
      setStatus("live");
    }).catch((e: unknown) => { if (dead) return; setCamErr(String((e as Error)?.name || "Error").slice(0, 40)); setStatus("denied"); });
    const fb = setTimeout(() => setFallback(true), DEFAULTS.scanReadyFallbackMs);
    return () => { dead = true; clearTimeout(fb); stream?.getTracks().forEach((x) => x.stop()); attachStream(null); };
  }, [deps.camera, attachStream, attempt]);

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
  const canCapture = status === "live" && (ready || fallback) && count === null;

  const snap = useCallback(() => {
    const v = video.current; if (!v) return;
    const size = Math.min(v.videoWidth || 720, v.videoHeight || 720);
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    const g = c.getContext("2d")!;
    g.translate(size, 0); g.scale(-1, 1); // match the mirrored preview the customer saw
    g.drawImage(v, ((v.videoWidth || size) - size) / 2, ((v.videoHeight || size) - size) / 2, size, size, 0, 0, size, size);
    setFlash(true);
    c.toBlob((b) => { if (b) capture(b); else { setFlash(false); setCount(null); setStatus("denied"); } }, "image/jpeg", 0.92);
  }, [capture]);

  // 3-2-1 countdown gives people time to settle before the shot.
  useEffect(() => {
    if (count === null) return;
    if (count === 0) { snap(); return; }
    const id = setTimeout(() => setCount(count - 1), DEFAULTS.countdownStepMs);
    return () => clearTimeout(id);
  }, [count, snap]);

  const start = () => (DEFAULTS.countdownSteps > 0 ? setCount(DEFAULTS.countdownSteps) : snap());

  const coach = count !== null ? t.scan.coach.count : !rep.light ? t.scan.coach.light : !rep.face ? t.scan.coach.face : !rep.still ? t.scan.coach.still : t.scan.coach.ready;

  const chip = (ok: boolean, label: string, id: string) => (
    <span className="k-status" data-ok={ok} data-testid={`chip-${id}`}>{ok ? CHECK : <i className="k-dot" />}{label}</span>
  );

  return (
    <Screen name="scan">
      <StepHeader step={2} name={t.stepNames.scan} />
      <Headline a={t.scan.h1} b={t.scan.h2} size={72} />
      <p className="lead" style={{ fontSize: "2.8rem" }}>{t.scan.hint}</p>
      <div className="k-cam" data-ready={ready}>
        <video ref={video} className="k-video" playsInline muted aria-hidden="true" />
        <i className="k-face" /><i className="k-br k-tl k-s" /><i className="k-br k-tr k-s" /><i className="k-br k-bl k-s" /><i className="k-br k-brr k-s" />
        {status === "live" && count === null && <i className="k-scanline" />}
        {count !== null && count > 0 && <div className="k-count" role="status" aria-live="assertive" key={count}>{count}</div>}
        {flash && <div className="k-flash" role="status"><span className="k-sr">{t.scan.flash}</span></div>}
        {status === "starting" && <p className="k-cam-msg" role="status">{t.scan.starting}</p>}
        {status === "denied" && (
          <div className="k-cam-err" role="alert"><p>{t.scan.denied}</p>
            {camErr && <p className="k-note" data-testid="cam-error">Code: {camErr}</p>}
            <button type="button" className="k-pillbtn" onClick={() => setAttempt((n) => n + 1)}>{t.scan.again}</button></div>
        )}
        {status === "live" && <p className="k-coach" role="status" data-ok={ready}>{coach}</p>}
        <div className="k-chips">{chip(rep.face, t.scan.face, "face")}{chip(rep.light, t.scan.light, "light")}{chip(rep.still, t.scan.still, "still")}</div>
      </div>
      <div className="k-capture">
        <button type="button" className="k-shutter" aria-label={t.scan.captureLabel} disabled={!canCapture} onClick={start}><span /></button>
        <span className="k-cap-label">{t.scan.capture}</span>
        <button type="button" className="k-back" onClick={() => go("privacy")}><Icon name="arrow" />{t.scan.back}</button>
      </div>
    </Screen>
  );
}
