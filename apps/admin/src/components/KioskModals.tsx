import { useState, type FormEvent } from "react";
import { Button } from "@hairapp/ui";
import { useAuth } from "../api/context";
import type { KioskDetail } from "../api/types";
import { Field, Modal, useAction, useToast } from "./ui";

export function AddKioskModal({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const { api } = useAuth();
  const { run, busy } = useAction(); const toast = useToast();
  const [name, setName] = useState(""); const [site, setSite] = useState("");
  const [made, setMade] = useState<KioskDetail | null>(null);
  const submit = async (e: FormEvent) => { e.preventDefault(); const k = await run(() => api.addKiosk(name, site)); if (k) { setMade(k); onAdded(k.id); } };
  if (made) {
    return (
      <Modal title="Kiosk added" onClose={onClose}>
        <p>Pair <strong>{made.name}</strong> with this one-time code:</p>
        <p className="code" aria-label="Pairing code">{made.pairingCode}</p>
        <ol className="steps">
          <li>On the kiosk, hold the Hairapp logo on the Welcome screen for 5 seconds.</li>
          <li>Enter the staff PIN, then this code.</li>
          <li>The kiosk shows as Online here within a minute.</li>
        </ol>
        <div className="btnrow">
          <Button variant="secondary" auto onClick={() => navigator.clipboard?.writeText(made.pairingCode ?? "").then(() => toast("Code copied"), () => toast("Copy failed. Select the code instead.", "err"))}>Copy code</Button>
          <Button auto onClick={onClose}>Done</Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Add kiosk" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Name"><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Kiosk 16" required /></Field>
        <Field label="Site" hint="Where it stands, for example SM Megamall, level 2."><input value={site} maxLength={120} onChange={(e) => setSite(e.target.value)} /></Field>
        <div className="btnrow"><Button variant="secondary" auto type="button" onClick={onClose}>Cancel</Button><Button auto type="submit" disabled={busy || !name.trim()}>Create kiosk</Button></div>
      </form>
    </Modal>
  );
}

export function EditKioskModal({ kiosk, onClose, onSaved }: { kiosk: { id: string; name: string; site: string }; onClose: () => void; onSaved: () => void }) {
  const { api } = useAuth();
  const { run, busy } = useAction();
  const [name, setName] = useState(kiosk.name); const [site, setSite] = useState(kiosk.site);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(async () => { await api.updateKiosk(kiosk.id, { name, site }); return true; }, "Saved")) { onSaved(); onClose(); }
  };
  return (
    <Modal title={`Edit ${kiosk.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Name"><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="Site" hint="Where it stands, for example SM Megamall, level 2."><input value={site} maxLength={120} onChange={(e) => setSite(e.target.value)} /></Field>
        <div className="btnrow"><Button variant="secondary" auto type="button" onClick={onClose}>Cancel</Button><Button auto type="submit" disabled={busy || !name.trim()}>Save changes</Button></div>
      </form>
    </Modal>
  );
}

export function DeleteKioskModal({ kiosk, onClose, onDeleted }: { kiosk: { id: string; name: string }; onClose: () => void; onDeleted: () => void }) {
  const { api } = useAuth();
  const { run, busy } = useAction();
  const remove = async () => {
    if (await run(async () => { await api.deleteKiosk(kiosk.id); return true; }, "Kiosk deleted")) { onClose(); onDeleted(); }
  };
  return (
    <Modal title={`Delete ${kiosk.name}?`} onClose={onClose}>
      <p>This permanently removes the kiosk and its session history. It cannot be undone. Retire it instead to keep the history.</p>
      <div className="btnrow"><Button variant="secondary" auto onClick={onClose}>Keep kiosk</Button>
        <Button auto className="danger-solid" disabled={busy} onClick={remove}>Delete permanently</Button></div>
    </Modal>
  );
}

export function PushUpdateModal({ onClose }: { onClose: () => void }) {
  const { api } = useAuth();
  const { run, busy } = useAction();
  const [version, setVersion] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = await run(() => api.pushUpdate(version), undefined);
    if (n !== undefined) { toastDone(n); onClose(); }
  };
  const toast = useToast();
  const toastDone = (n: number) => toast(`Update ${version.trim()} queued for ${n} kiosk${n === 1 ? "" : "s"}. Each applies it when idle on the Welcome screen.`);
  return (
    <Modal title="Push update" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p className="sub">Every active kiosk checks for this on its next heartbeat and reloads to the newest build when nobody is using it.</p>
        <Field label="Version"><input value={version} maxLength={40} onChange={(e) => setVersion(e.target.value)} placeholder="1.5.0" required /></Field>
        <div className="btnrow"><Button variant="secondary" auto type="button" onClick={onClose}>Cancel</Button><Button auto type="submit" disabled={busy || !version.trim()}>Push to all kiosks</Button></div>
      </form>
    </Modal>
  );
}
