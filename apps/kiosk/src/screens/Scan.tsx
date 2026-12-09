import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { DEFAULTS } from "../config/consent";
import { saveCameraChoice, loadCameraChoice, type CameraDevice, type FrameReport } from "../camera/types";
import { Headline, Screen, Split, StepHeader } from "../components/common";

const CHECK = <svg className="hx-icon k-chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>;
/** No frame within this long after the camera opens means "on but black" (wrong or dead camera). */
export const NO_FRAMES_MS = 3000;
/** getUserMedia that never settles (hidden permission prompt, stuck USB driver) becomes a "Timeout" error after this. */
export const START_TIMEOUT_MS = 10000;
const ERR_KEYS = ["NotAllowedError", "NotFoundError", "NotReadableError", "OverconstrainedError", "NoCameraApi", "Timeout"] as const;
type ErrKey = (typeof ERR_KEYS)[number];

type VideoWithRvfc = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number; cancelVideoFrameCallback?: (h: number) => void };

/** Calls onFrame for every decoded frame: requestVideoFrameCallback when the browser has it, else a timer on currentTime. */
function watchFrames(v: VideoWithRvfc, onFrame: () => void): () => void {
  if (typeof v.requestVideoFrameCallback === "function") {
    let h = 0; let on = true;
    const tick = () => { if (!on) return; onFrame(); h = v.requestVideoFrameCallback!(tick); };
    h = v.requestVideoFrameCallback(tick);
    return () => { on = false; v.cancelVideoFrameCallback?.(h); };
  }
  let last = -1;
  const id = setInterval(() => { if (v.videoWidth > 0 && v.currentTime !== last) { last = v.currentTime; onFrame(); } }, 100);
  return () => clearInterval(id);
}

const debugOn = () => { try { return new URLSearchParams(location.search).get("debug") === "1"; } catch { return false; } };

export function Scan() {
  const { deps, attachStream, capture, go } = useSession();
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frames = useRef(0);
  const [status, setStatus] = useState<"starting" | "live" | "denied">("starting");
  const [camErr, setCamErr] = useState("");
  const [noFrames, setNoFrames] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cams, setCams] = useState<CameraDevice[]>([]);
  const [pick, setPick] = useState<string | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [rep, setRep] = useState<FrameReport>({ face: false, light: false, still: false });
  const [fallback, setFallback] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const checks = !!deps.camera.checksFrames;
  const [debug] = useState(debugOn);

  const refreshCams = useCallback(() => { void deps.camera.list?.().then(setCams).catch(() => {}); }, [deps.camera]);

  // Start the camera. Re-runs on "Try again" or a camera pick. Stops the stream on leave.
  useEffect(() => {
    let dead = false; let s: MediaStream | null = null;
    setStatus("starting"); setCount(null); setFallback(false); setCamErr(""); setNoFrames(false); setPaused(false); frames.current = 0;
    let late = false;
    refreshCams(); // list cameras now too, so ?debug=1 shows them even if opening hangs
    const giveUp = setTimeout(() => { if (dead) return; late = true; setCamErr("Timeout"); setStatus("denied"); refreshCams(); }, START_TIMEOUT_MS);
    deps.camera.start(pick).then((got) => {
      clearTimeout(giveUp);
      if (dead || late) { got.getTracks().forEach((x) => x.stop()); return; }
      s = got; stream.current = got; attachStream(got);
      for (const tr of got.getTracks()) {
        // Unplugged or permission revoked mid-session: show the message, not a frozen frame.
        tr.addEventListener?.("ended", () => { if (!dead) { setCamErr("NotReadableError"); setStatus("denied"); } });
        tr.addEventListener?.("mute", () => !dead && setPaused(true));
        tr.addEventListener?.("unmute", () => !dead && setPaused(false));
      }
      const v = video.current;
      if (v) {
        v.srcObject = got;
        const play = () => { void v.play().catch(() => {}); };
        if (v.readyState >= 1) play(); else v.addEventListener("loadedmetadata", play, { once: true });
      }
      setStatus("live");
      refreshCams();
    }).catch((e: unknown) => {
      clearTimeout(giveUp);
      if (dead || late) return;
      setCamErr(String((e as Error)?.name || "Error").slice(0, 40)); setStatus("denied"); refreshCams();
    });
    const fb = setTimeout(() => setFallback(true), DEFAULTS.scanReadyFallbackMs);
    return () => { dead = true; clearTimeout(fb); clearTimeout(giveUp); s?.getTracks().forEach((x) => x.stop()); stream.current = null; attachStream(null); };
  }, [deps.camera, attachStream, attempt, pick, refreshCams]);

  // Frame watchdog: count real frames; none within NO_FRAMES_MS means the camera is open but black.
  useEffect(() => {
    if (status !== "live" || !checks || !video.current) return;
    const v = video.current as VideoWithRvfc;
    const stopWatch = watchFrames(v, () => { if (v.videoWidth > 0) { frames.current++; if (frames.current === 1) setNoFrames(false); } });
    const to = setTimeout(() => { if (frames.current === 0 || v.videoWidth === 0) setNoFrames(true); }, NO_FRAMES_MS);
    return () => { stopWatch(); clearTimeout(to); };
  }, [status, checks]);

  // Face/light/still checks, only on frames that really have pixels; on each new frame where supported.
  useEffect(() => {
    if (status !== "live" || !video.current) return;
    const det = deps.detector();
    const v = video.current as VideoWithRvfc;
    let busy = false; let lastRun = 0;
    const run = async () => {
      const now = Date.now();
      if (busy || now - lastRun < 200 || v.readyState < 2 || v.videoWidth === 0) return;
      busy = true; lastRun = now;
      try { setRep(await det.analyze({ video: v })); } catch { /* keep last */ } finally { busy = false; }
    };
    if (typeof v.requestVideoFrameCallback === "function") return watchFrames(v, () => void run());
    const iv = setInterval(() => void run(), 200);
    return () => clearInterval(iv);
  }, [status, deps]);

  const ready = rep.face && rep.light && rep.still;
  const canCapture = status === "live" && (ready || fallback) && count === null && !(checks && noFrames);

  const snap = useCallback(() => {
    const v = video.current; if (!v) return;
    if (checks && v.videoWidth === 0) { setCount(null); setNoFrames(true); return; } // never capture a black frame
    const size = Math.min(v.videoWidth || 720, v.videoHeight || 720);
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    const g = c.getContext("2d")!;
    g.translate(size, 0); g.scale(-1, 1); // match the mirrored preview the customer saw
    g.drawImage(v, ((v.videoWidth || size) - size) / 2, ((v.videoHeight || size) - size) / 2, size, size, 0, 0, size, size);
    setFlash(true);
    c.toBlob((b) => { if (b) capture(b); else { setFlash(false); setCount(null); setStatus("denied"); } }, "image/jpeg", 0.92);
  }, [capture, checks]);

  // 3-2-1 countdown gives people time to settle before the shot.
  useEffect(() => {
    if (count === null) return;
    if (count === 0) { snap(); return; }
    const id = setTimeout(() => setCount(count - 1), DEFAULTS.countdownStepMs);
    return () => clearTimeout(id);
  }, [count, snap]);

  const start = () => (DEFAULTS.countdownSteps > 0 ? setCount(DEFAULTS.countdownSteps) : snap());
  const choose = (id: string) => { saveCameraChoice(id); setPick(id); setAttempt((n) => n + 1); };

  const counting = count === null ? "" : count >= 3 ? t.scan.coach.count : count === 2 ? t.scan.coach.look : t.scan.coach.smile;
  const coach = count !== null ? counting : !rep.light ? t.scan.coach.light : !rep.face ? t.scan.coach.face : !rep.still ? t.scan.coach.still : t.scan.coach.ready;
  const errText = (ERR_KEYS as readonly string[]).includes(camErr) ? t.scan.err[camErr as ErrKey] : t.scan.denied;
  const current = stream.current?.getVideoTracks?.()[0]?.getSettings?.().deviceId ?? pick ?? loadCameraChoice() ?? "";

  const picker = cams.length > 0 && (
    <label className="k-campick">{t.scan.pickCamera}
      <select value={cams.some((c) => c.deviceId === current) ? current : ""} onChange={(e) => e.target.value && choose(e.target.value)} aria-label={t.scan.pickCamera}>
        {!cams.some((c) => c.deviceId === current) && <option value="">—</option>}
        {cams.map((c) => <option key={c.deviceId} value={c.deviceId}>{c.label}</option>)}
      </select>
    </label>
  );

  const chip = (ok: boolean, label: string, id: string) => (
    <span className="k-status" data-ok={ok} data-testid={`chip-${id}`}>{ok ? CHECK : <i className="k-dot" />}{label}</span>
  );

  return (
    <Screen name="scan">
      <StepHeader step={2} name={t.stepNames.scan} />
      <Split top={<>
      <Headline a={t.scan.h1} b={t.scan.h2} size={72} />
      <p className="lead" style={{ fontSize: "2.8rem" }}>{t.scan.hint}</p></>} main={
      <div className="k-cam" data-ready={ready} data-face={rep.face} data-live={status === "live"} data-counting={count !== null}>
        <video ref={video} className="k-video" autoPlay playsInline muted aria-hidden="true" />
        <i className="k-face">{status === "live" && count === null && !ready && <i className="k-scanline" />}</i>
        {count !== null && count > 0 && (
          <div className="k-count" role="status" aria-live="assertive" key={count}>
            <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle className="k-count-ring" cx="50" cy="50" r="46" pathLength="100" style={{ animationDuration: `${DEFAULTS.countdownStepMs}ms` }} /></svg>
            <b>{count}</b>
          </div>
        )}
        {flash && <div className="k-flash" role="status"><span className="k-sr">{t.scan.flash}</span></div>}
        {status === "starting" && <p className="k-cam-msg" role="status">{t.scan.starting}</p>}
        {status === "denied" && (
          <div className="k-cam-err" role="alert"><p>{errText}</p>
            {camErr && <p className="k-note" data-testid="cam-error">Code: {camErr}</p>}
            {picker}
            <button type="button" className="k-pillbtn" onClick={() => setAttempt((n) => n + 1)}>{t.scan.again}</button></div>
        )}
        {status === "live" && checks && noFrames && (
          <div className="k-cam-err" role="alert"><p>{t.scan.err.noFrames}</p>
            <p className="k-note" data-testid="cam-error">Code: NoFrames</p>
            {picker}
            <button type="button" className="k-pillbtn" onClick={() => setAttempt((n) => n + 1)}>{t.scan.again}</button></div>
        )}
        {status === "live" && paused && !noFrames && <p className="k-cam-msg" role="status">{t.scan.err.paused}</p>}
        {status === "live" && !noFrames && !paused && <p className="k-coach" role="status" data-ok={ready}>{coach}</p>}
        <div className="k-chips">{chip(rep.face, t.scan.face, "face")}{chip(rep.light, t.scan.light, "light")}{chip(rep.still, t.scan.still, "still")}</div>
      </div>} bottom={<>
      {debug && <CameraDebug video={video} stream={stream} frames={frames} cams={cams} err={camErr} noFrames={noFrames} onPick={choose} />}
      <div className="k-capture">
        <button type="button" className="k-shutter" aria-label={t.scan.captureLabel} disabled={!canCapture} onClick={start}><span /></button>
        <span className="k-cap-label">{t.scan.capture}</span>
        <button type="button" className="k-back" onClick={() => go("audience")}><Icon name="arrow" />{t.scan.back}</button>
      </div></>} />
    </Screen>
  );
}

/** ?debug=1: live camera facts for staff and support. Refreshes twice a second. */
function CameraDebug({ video, stream, frames, cams, err, noFrames, onPick }: {
  video: React.RefObject<HTMLVideoElement | null>; stream: React.RefObject<MediaStream | null>; frames: React.RefObject<number>;
  cams: CameraDevice[]; err: string; noFrames: boolean; onPick: (id: string) => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, []);
  const tr = stream.current?.getVideoTracks?.()[0];
  let settings = "";
  try { settings = JSON.stringify(tr?.getSettings?.() ?? {}, null, 1); } catch { settings = "?"; }
  const v = video.current;
  const secure = typeof window !== "undefined" ? String(window.isSecureContext) : "?";
  return (
    <div className="k-camdebug" data-testid="cam-debug">
      <b>Camera debug</b>
      <div>secure context: {secure} · error: {err || "none"} · no frames: {String(noFrames)}</div>
      <div>track: {tr ? `${tr.label || "(no label)"} · readyState ${tr.readyState} · muted ${String(tr.muted)} · enabled ${String(tr.enabled)}` : "none"}</div>
      <div>video: {v ? `${v.videoWidth}x${v.videoHeight} · readyState ${v.readyState} · paused ${String(v.paused)}` : "none"} · frames {frames.current}</div>
      <pre>{settings}</pre>
      <div>videoinput devices ({cams.length}):</div>
      <ul>{cams.map((c) => <li key={c.deviceId}><button type="button" onClick={() => onPick(c.deviceId)}>use</button> {c.label} <small>{c.deviceId.slice(0, 10)}</small></li>)}</ul>
    </div>
  );
}
