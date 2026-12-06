import { useEffect, useRef, useState } from "react";

/**
 * Wipe-after-idle. Any touch resets the timer. On screens that hold customer data
 * a "Still there?" prompt shows for the last `promptMs` before the reset.
 */
export function useIdle(opts: { active: boolean; withPrompt: boolean; idleMs: number; promptMs: number; onReset: () => void }) {
  const { active, withPrompt, idleMs, promptMs, onReset } = opts;
  const [warning, setWarning] = useState(false);
  const reset = useRef(onReset); reset.current = onReset;
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => { setWarning(false); setTick((n) => n + 1); };
    window.addEventListener("pointerdown", bump, true);
    window.addEventListener("keydown", bump, true);
    return () => { window.removeEventListener("pointerdown", bump, true); window.removeEventListener("keydown", bump, true); };
  }, []);

  useEffect(() => {
    if (!active) { setWarning(false); return; }
    const warnT = withPrompt ? setTimeout(() => setWarning(true), Math.max(0, idleMs - promptMs)) : undefined;
    const resetT = setTimeout(() => { setWarning(false); reset.current(); }, idleMs);
    return () => { clearTimeout(warnT); clearTimeout(resetT); };
  }, [active, withPrompt, idleMs, promptMs, tick]);

  return { warning, dismiss: () => { setWarning(false); setTick((n) => n + 1); } };
}
