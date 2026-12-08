import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import type { FleetKiosk } from "../api/types";
import { AddKioskModal, DeleteKioskModal, EditKioskModal } from "../components/KioskModals";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, Field, Modal, StatusBadge, relTime, useAction } from "../components/ui";

export function Kiosks() {
  const { api, canEdit } = useAuth();
  const [showRetired, setShowRetired] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<FleetKiosk | null>(null);
  const [deleting, setDeleting] = useState<FleetKiosk | null>(null);
  const list = useLoad(() => api.fleet(showRetired), [api, showRetired], 15_000);
  const paged = usePaged(list.data ?? []);
  return (
    <>
      <TopBar title="Kiosks" subtitle="Every kiosk in the fleet. Open one to pair it or send a command.">
        {canEdit && <Button auto onClick={() => setAdding(true)}>Add kiosk</Button>}
      </TopBar>
      <ErrorNote message={list.error} retry={list.reload} />
      <section className="card">
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>Kiosk</th><th>Status</th><th>Last seen</th><th>Version</th><th>Printer</th>{canEdit && <th aria-label="Actions" />}</tr></thead>
            <tbody>
              {paged.rows.map((k) => (
                <tr key={k.id}>
                  <td><Link className="rowlink" to={`/kiosks/${k.id}`}><strong>{k.name}</strong></Link><small>{k.site}</small></td>
                  <td><StatusBadge status={k.status} /></td>
                  <td className="muted">{relTime(k.lastSeenAt)}</td>
                  <td className="muted">{k.version ?? "–"}</td>
                  <td className="muted">{!k.printerOk ? "Problem" : k.paperLow ? "Paper low" : "OK"}</td>
                  {canEdit && (
                    <td className="rowactions">
                      <div className="btnrow tight end-right">
                        <Button variant="secondary" auto aria-label={`Edit ${k.name}`} onClick={() => setEditing(k)}>Edit</Button>
                        <Button variant="secondary" auto className="danger" aria-label={`Delete ${k.name}`} onClick={() => setDeleting(k)}>Delete</Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!list.loading && (list.data ?? []).length === 0 && <Empty>No kiosks yet. Add one to get a pairing code.</Empty>}
        </div>
        <Pager {...paged} noun="kiosks" />
        <label className="check"><input type="checkbox" checked={showRetired} onChange={(e) => { setShowRetired(e.target.checked); paged.setPage(0); }} /> Show retired kiosks</label>
      </section>
      {adding && <AddKioskModal onClose={() => setAdding(false)} onAdded={(id) => { paged.reveal((k) => k.id === id); void list.reload(); }} />}
      {editing && <EditKioskModal kiosk={editing} onClose={() => setEditing(null)} onSaved={() => void list.reload()} />}
      {deleting && <DeleteKioskModal kiosk={deleting} onClose={() => setDeleting(null)} onDeleted={() => void list.reload()} />}
    </>
  );
}

export function KioskDetail() {
  const { id = "" } = useParams();
  const { api, canEdit } = useAuth();
  const nav = useNavigate();
  const k = useLoad(() => api.kiosk(id), [api, id], 15_000);
  const hb = useLoad(() => api.heartbeats(id, 20), [api, id], 15_000);
  const { run, busy } = useAction();
  const [name, setName] = useState<string | null>(null); const [site, setSite] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"reset" | "delete" | null>(null);
  const d = k.data;
  if (!d) return <><TopBar title="Kiosk" /><ErrorNote message={k.error} retry={k.reload} />{k.loading && <p className="muted">Loading…</p>}</>;
  const nm = name ?? d.name, st = site ?? d.site;

  return (
    <>
      <TopBar title={d.name} subtitle={d.site || "No site set"}>
        <StatusBadge status={d.status} />
      </TopBar>
      <p><Link to="/kiosks" className="linkbtn">← All kiosks</Link></p>
      <div className="cols">
        <section className="card grow2">
          <h2>Details</h2>
          <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await api.updateKiosk(id, { name: nm, site: st }); setName(null); setSite(null); await k.reload(); }, "Saved"); }}>
            <Field label="Name"><input value={nm} maxLength={80} disabled={!canEdit} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Site"><input value={st} maxLength={120} disabled={!canEdit} onChange={(e) => setSite(e.target.value)} /></Field>
            {canEdit && <div className="btnrow"><Button auto type="submit" disabled={busy || !nm.trim() || (nm === d.name && st === d.site)}>Save changes</Button></div>}
          </form>
          <dl className="facts">
            <div><dt>Last seen</dt><dd>{relTime(d.lastSeenAt)}</dd></div>
            <div><dt>Version</dt><dd>{d.version ?? "–"}</dd></div>
            <div><dt>Printer</dt><dd>{!d.printerOk ? "Problem" : d.paperLow ? "Paper low" : "OK"}</dd></div>
          </dl>
        </section>
        <div className="stackcol">
          <section className="card">
            <h2>Pairing</h2>
            {d.pairingCode ? (<><p className="sub">Enter this one-time code on the kiosk's staff screen.</p><p className="code" aria-label="Pairing code">{d.pairingCode}</p></>) : <p className="sub">This kiosk is paired.</p>}
            {canEdit && <Button variant="secondary" auto onClick={() => setConfirm("reset")}>{d.pairingCode ? "New code" : "Unpair and make a new code"}</Button>}
          </section>
          <section className="card">
            <h2>Remote commands</h2>
            <div className="btnrow">
              <Button variant="secondary" auto disabled={!canEdit || busy} onClick={() => run(() => api.sendCommand(id, "restart"), "Restart queued")}>Restart</Button>
              <Button variant="secondary" auto disabled={!canEdit || busy} onClick={() => run(() => api.sendCommand(id, "reload"), "Reload queued")}>Reload</Button>
            </div>
            <p className="sub">Applied on the kiosk's next check-in, when it is on the Welcome screen.</p>
          </section>
          {canEdit && (
            <section className="card">
              <h2>Retire or remove</h2>
              <div className="btnrow">
                <Button variant="secondary" auto disabled={busy} onClick={() => run(async () => { await api.setRetired(id, !d.retired); await k.reload(); }, d.retired ? "Kiosk restored" : "Kiosk retired")}>{d.retired ? "Restore kiosk" : "Retire kiosk"}</Button>
                <Button variant="secondary" auto className="danger" onClick={() => setConfirm("delete")}>Delete</Button>
              </div>
              <p className="sub">Retiring stops it connecting and hides it from the fleet. Deleting also removes its session history.</p>
            </section>
          )}
        </div>
      </div>
      <section className="card">
        <h2>Heartbeat history</h2>
        <ErrorNote message={hb.error} retry={hb.reload} />
        {hb.data && hb.data.length === 0 && <Empty>No heartbeats yet.</Empty>}
        {hb.data && hb.data.length > 0 && (
          <div className="tablewrap"><table className="table"><thead><tr><th>Time</th><th>Status</th><th>Version</th><th>Uptime</th></tr></thead>
            <tbody>{hb.data.map((h) => <tr key={h.at}><td>{new Date(h.at).toLocaleString()}</td><td>{h.status}</td><td className="muted">{h.version ?? "–"}</td><td className="muted">{Math.round(h.uptimeS / 60)} min</td></tr>)}</tbody></table></div>
        )}
      </section>
      {confirm === "reset" && (
        <Modal title="Make a new pairing code?" onClose={() => setConfirm(null)}>
          <p>This disconnects the kiosk until staff enter the new code on it.</p>
          <div className="btnrow"><Button variant="secondary" auto onClick={() => setConfirm(null)}>Cancel</Button>
            <Button auto onClick={async () => { await run(() => api.resetPairing(id), "New code created"); setConfirm(null); await k.reload(); }}>Make new code</Button></div>
        </Modal>
      )}
      {confirm === "delete" && <DeleteKioskModal kiosk={d} onClose={() => setConfirm(null)} onDeleted={() => nav("/kiosks")} />}
    </>
  );
}
