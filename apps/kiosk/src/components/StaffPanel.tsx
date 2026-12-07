import { useRef, useState } from "react";
import { Button } from "@hairapp/ui";
import { ApiError, clearIdentity, loadIdentity, saveIdentity, type KioskApi } from "../api/client";
import { APP_VERSION, loadHardware, saveHardware } from "../api/fleet";

/** Hold the logo for 5 seconds to open staff tools. */
export function useLongPress(onTrigger: () => void, ms = 5000) {
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = () => clearTimeout(t.current);
  return {
    onPointerDown: () => { stop(); t.current = setTimeout(onTrigger, ms); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
  };
}

/** Staff PIN, then: pair this kiosk, force reload, show version. The PIN is a casual-use gate; the pairing code is the real secret. */
export function StaffPanel({ api, pin, onClose }: { api: KioskApi | null; pin: string | undefined; onClose: () => void }) {
  const [entered, setEntered] = useState("");
  const [ok, setOk] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const id = loadIdentity();
  const [hw, setHw] = useState(loadHardware);
  const setHardware = (p: Partial<typeof hw>) => { const n = { ...hw, ...p }; setHw(n); saveHardware(n); };

  const pair = async () => {
    if (!api) return;
    setBusy(true); setMsg("");
    try { saveIdentity(await api.pair(code.trim().toUpperCase())); location.reload(); }
    catch (e) { setMsg(e instanceof ApiError && e.status === 404 ? "Invalid or already used code." : e instanceof ApiError && e.status === 429 ? "Too many tries. Wait a minute." : "Could not reach the server."); }
    finally { setBusy(false); }
  };

  return (
    <div className="k-modal k-staff" role="dialog" aria-modal="true" aria-label="Staff">
      <div className="k-modal-card">
        <h2>Staff</h2>
        {!pin && <p className="lead">Staff tools are disabled. Set VITE_STAFF_PIN when building the kiosk.</p>}
        {pin && !ok && (
          <>
            <input className="k-input" inputMode="numeric" type="password" autoComplete="off" aria-label="Staff PIN" value={entered} onChange={(e) => setEntered(e.target.value)} />
            <Button onClick={() => {
              if (Date.now() < lockUntil) { setMsg("Too many tries. Wait 30 seconds."); return; }
              if (entered === pin) { setOk(true); setMsg(""); return; }
              const n = fails + 1; setEntered("");
              if (n >= 5) { setFails(0); setLockUntil(Date.now() + 30_000); setMsg("Too many tries. Wait 30 seconds."); } else { setFails(n); setMsg("Wrong PIN"); }
            }}>Unlock</Button>
          </>
        )}
        {pin && ok && (
          <>
            <p className="k-note">Version {APP_VERSION} · {id ? `Paired as ${id.name ?? id.id}` : "Not paired"}</p>
            {api ? (
              <>
                <input className="k-input" aria-label="Pairing code" autoCapitalize="characters" autoComplete="off" placeholder="Pairing code" value={code} onChange={(e) => setCode(e.target.value)} />
                <Button disabled={busy || code.trim().length < 8} onClick={pair}>Pair this kiosk</Button>
                {id && <Button variant="secondary" onClick={() => { clearIdentity(); location.reload(); }}>Unpair</Button>}
              </>
            ) : <p className="k-note">No server configured (demo mode).</p>}
            <label className="k-note"><input type="checkbox" checked={!hw.printerOk} onChange={(e) => setHardware({ printerOk: !e.target.checked })} /> Printer problem</label>
            <label className="k-note"><input type="checkbox" checked={hw.paperLow} onChange={(e) => setHardware({ paperLow: e.target.checked })} /> Paper low</label>
            <Button variant="secondary" onClick={() => location.reload()}>Force reload</Button>
          </>
        )}
        {msg && <p className="k-note" role="alert">{msg}</p>}
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}
