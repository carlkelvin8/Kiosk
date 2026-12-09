import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import QRCode from "qrcode";
import { Button, Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { colorById, colorLabel, type HairColor } from "../catalog";
import { Screen, Split, StepHeader } from "../components/common";
import { PrintSheet } from "../components/PrintSheet";
import { photoLink } from "../photo/link";

export const WAIT_STEP_MS = 4000;

/** The color name, with its code kept whole: "0-00" must never break across two lines. */
function ColorName({ color }: { color: HairColor }) {
  const t = useT();
  const label = colorLabel(color, t.colorGroups, t.colors);
  if (!color.code || !label.endsWith(color.code)) return <>{label}</>;
  return <>{label.slice(0, -color.code.length)}<b className="k-code">{color.code}</b></>;
}

/** [milliseconds, slider position]. 100 shows only "before", 0 only "after"; it ends in the middle for dragging. */
const REVEAL: Array<[number, number]> = [[0, 100], [500, 100], [2100, 0], [2900, 0], [3600, 50]];
export function revealAt(ms: number): number {
  const i = REVEAL.findIndex(([t]) => t > ms);
  if (i < 0) return REVEAL[REVEAL.length - 1]![1];
  const [t0, from] = REVEAL[Math.max(0, i - 1)]!, [t1, to] = REVEAL[i]!;
  const x = Math.min(1, Math.max(0, (ms - t0) / (t1 - t0 || 1)));
  return from + (to - from) * (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
}

/** Sweeps from before to after when a new preview arrives. Returns a stop function for when the customer takes over. */
function useReveal(url: string | null, setPos: (p: number) => void) {
  const stop = useRef<() => void>(() => {});
  useLayoutEffect(() => { // before paint, so the finished look never flashes first
    if (!url || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      setPos(revealAt(now - start));
      if (now - start < REVEAL[REVEAL.length - 1]![0]) frame = requestAnimationFrame(step);
    };
    setPos(revealAt(0));
    frame = requestAnimationFrame(step);
    stop.current = () => cancelAnimationFrame(frame);
    return stop.current;
  }, [url, setPos]);
  return () => stop.current();
}

/** Shown while the AI works. The lines move forward and rest on the last one: they never loop back, which would look stuck. */
function Waiting() {
  const t = useT();
  const lines = [t.result.generating, ...t.result.steps];
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= lines.length - 1) return;
    const timer = setTimeout(() => setStep(step + 1), WAIT_STEP_MS);
    return () => clearTimeout(timer);
  }, [step, lines.length]);
  return <>
    <i className="k-scanline" />
    <span className="k-magic" aria-hidden="true">
      <svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /></svg>
      <i /><i /><i />
    </span>
    <p className="k-step" key={step}>{lines[step]}</p>
    <span className="k-dots" aria-hidden="true">{lines.map((line, i) => <i key={line} data-on={i <= step} />)}</span>
    <span className="k-progress" aria-hidden="true"><i /></span>
    <p className="k-wait">{t.result.wait}</p>
  </>;
}

export function Result() {
  const s = useSession();
  const { state, deps } = s;
  const t = useT();
  const [pos, setPos] = useState(50);
  const [styleName, setStyleName] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  // Open only right after "To phone": the link outlives this screen, the popup must not.
  const [showQr, setShowQr] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState<"delete" | "restart" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const color = colorById(state.colorId);

  useEffect(() => { deps.catalog.load().then((l) => setStyleName(l.find((x) => x.id === state.styleId)?.name ?? "")).catch(() => {}); }, [deps.catalog, state.styleId]);
  useEffect(() => {
    if (!state.shareUrl) { setQr(null); return; }
    let off = false;
    const link = photoLink(state.shareUrl, import.meta.env.VITE_SUPABASE_URL, new URL(import.meta.env.BASE_URL, location.origin).href, { style: styleName, colorId: state.colorId, lang: state.lang });
    QRCode.toDataURL(link, { margin: 1, width: 640 }).then((u) => !off && setQr(u));
    return () => { off = true; };
  }, [state.shareUrl, state.colorId, state.lang, styleName]);

  const move = (e: PointerEvent) => {
    if (!box.current || (e.pointerType === "mouse" && e.buttons === 0)) return;
    const r = box.current.getBoundingClientRect();
    stopReveal();
    setTouched(true);
    setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
  };
  // Keep tracking the finger even if it slides off the frame.
  const down = (e: PointerEvent<HTMLDivElement>) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ } move(e); };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") stopReveal();
    if (e.key === "ArrowLeft") setPos((p) => Math.max(0, p - 5));
    if (e.key === "ArrowRight") setPos((p) => Math.min(100, p + 5));
  };

  const ready = state.previewStatus === "ready" && state.previewUrl;
  const busy = state.previewStatus === "loading" || state.previewStatus === "idle";
  const stopReveal = useReveal(ready ? state.previewUrl : null, setPos);

  const save = () => {
    const b = s.getPreviewBlob(); if (!b) return;
    const u = URL.createObjectURL(b); const a = document.createElement("a");
    a.href = u; a.download = b.type === "image/png" ? "hairapp-preview.png" : "hairapp-preview.jpg"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    setSaved(true); setTimeout(() => setSaved(false), 2500);
  };
  const print = async () => { try { await deps.printer.print(); s.markPrinted(); } catch { /* printer busy: stay on screen */ } };
  const phone = async () => { setSharing(true); setShareFailed(false); try { await s.shareToPhone(); setShowQr(true); } catch { setShareFailed(true); } finally { setSharing(false); } };

  return (
    <Screen name="result">
      <StepHeader step={4} name={t.stepNames.result} />
      <Split top={
        // The RR logo stands where the headline was; its text keeps the screen's heading for screen readers.
        <h1 className="k-rrlogo"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt={`${t.result.h1} ${t.result.h2}`} /></h1>} main={
      <><div className="k-compare" ref={box} onPointerDown={down} onPointerMove={move} style={{ touchAction: "none" }}>
        {state.photoUrl && <img className="k-img" src={state.photoUrl} alt="" />}
        {ready && <img className="k-img k-after" src={state.previewUrl!} alt="" style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />}
        {!ready && (
          <div className={busy ? "k-overlay k-busy" : "k-overlay"} role="status">
            {busy && <Waiting key={`${state.styleId}-${state.colorId}`} />}
            {state.previewStatus === "error" && <><p>{t.result.failed}</p><Button auto variant="secondary" onClick={s.retry}>{t.result.retry}</Button></>}
            {state.previewStatus === "unavailable" && <p>{t.result.unavailable}</p>}
          </div>
        )}
        {ready && <>
          <i className="k-divider" style={{ left: `${pos}%` }} />
          <button className="k-handle" role="slider" aria-label={t.result.compare} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)}
            style={{ left: `${pos}%` }} onKeyDown={key}><svg className="hx-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 8l-4 4 4 4M15 8l4 4-4 4" /></svg></button>
        </>}
        {ready && !touched && <span className="k-hint" aria-hidden="true">{t.result.drag}</span>}
        <span className="k-tag k-before">{t.result.before}</span><span className="k-tag k-aftertag">{t.result.after}</span>
      </div>
      <div className="k-bar">
        <p><small>{t.print.style}</small><strong>{styleName}</strong></p>
        <p><small>{t.print.color}</small><strong><i style={{ background: color.hex }} aria-hidden="true" /><span><ColorName color={color} /></span></strong></p>
      </div></>} bottom={<>
      <div className="k-actions">
        <button className="k-tile k-tile-primary" disabled={!ready} onClick={print}><Icon name="printer" />{t.result.print}</button>
        <button className="k-tile" disabled={!ready || sharing} onClick={phone}><Icon name="phone" />{sharing ? t.result.sharing : t.result.phone}</button>
        <button className="k-tile" disabled={!ready} onClick={save}><Icon name="save" />{saved ? t.result.saved : t.result.save}</button>
      </div>
      {shareFailed && <p className="k-note" role="alert">{t.result.shareFailed}</p>}
      <div className="stack k-foot">
        <div className="row" style={{ justifyContent: "center" }}>
          <Button variant="secondary" auto onClick={() => s.go("gallery")}>{t.result.changeStyle}</Button>
          <Button variant="ghost" auto onClick={() => setConfirming("restart")}>{t.result.startOver}</Button>
        </div>
        <span className="k-note">{t.result.deleted}</span>
        <button className="k-link" onClick={() => setConfirming("delete")}>{t.result.deleteNow}</button>
      </div></>} />
      {showQr && qr && state.shareUrl && (
        <div className="k-modal" role="dialog" aria-modal="true" aria-label={t.result.phone}>
          <div className="k-modal-card">
            <h2>{t.result.scanQr}</h2>
            <img src={qr} alt="QR code" width={240} height={240} className="k-qr" />
            <p className="k-note">{t.result.linkExpires}</p>
            <Button variant="secondary" onClick={() => setShowQr(false)}>{t.result.close}</Button>
          </div>
        </div>
      )}
      {confirming && (
        <div className="k-modal" role="alertdialog" aria-modal="true" aria-label={confirming === "delete" ? t.result.confirmTitle : t.result.restartTitle}>
          <div className="k-modal-card">
            <h2>{confirming === "delete" ? t.result.confirmTitle : t.result.restartTitle}</h2>
            <p className="lead">{t.result.confirmBody}</p>
            <Button autoFocus onClick={() => setConfirming(null)}>{confirming === "delete" ? t.result.keep : t.result.stay}</Button>
            <Button variant="secondary" onClick={s.wipe}>{confirming === "delete" ? t.result.confirmDelete : t.result.confirmRestart}</Button>
          </div>
        </div>
      )}
      {state.previewUrl && <PrintSheet photo={state.previewUrl} styleName={styleName} color={color} />}
    </Screen>
  );
}
