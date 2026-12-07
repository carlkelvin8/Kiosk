import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { colorName, downloadCsv, toCsv } from "../api/insights";
import { PAGE_SIZE, Pager } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, fmtDuration, useAction } from "../components/ui";


export function Sessions() {
  const { api } = useAuth();
  const [page, setPage] = useState(0);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const range = { from: from || undefined, to: to || undefined };
  const r = useLoad(() => api.sessions(page, PAGE_SIZE, range), [api, page, from, to]);
  const { run, busy } = useAction();
  const exportCsv = () => run(async () => {
    const rows = await api.allSessions(range);
    downloadCsv("sessions.csv", toCsv(["Kiosk", "Started", "Duration (s)", "Style", "Color", "Color code", "Printed", "Sent to phone"],
      rows.map((s) => [s.kioskName, s.startedAt, s.durationS, s.styleName, s.colorHex ? colorName(s.colorHex) : null, s.colorHex, s.printed, s.sentToPhone])));
  });
  const total = r.data?.total ?? 0; const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <TopBar title="Sessions" subtitle="Anonymous usage events. No photos and no personal data are ever recorded." />
      <ErrorNote message={r.error} retry={r.reload} />
      <div className="toolbar">
        <div className="tabs">
          <label className="inline">From <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(0); }} /></label>
          <label className="inline">To <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(0); }} /></label>
        </div>
        <Button variant="secondary" auto disabled={busy || total === 0} onClick={() => void exportCsv()}>Export CSV</Button>
      </div>
      <section className="card">
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>Kiosk</th><th>Started</th><th>Duration</th><th>Style</th><th>Color</th><th>Printed</th><th>Sent to phone</th></tr></thead>
            <tbody>
              {(r.data?.rows ?? []).map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.kioskName}</strong></td>
                  <td className="muted">{new Date(s.startedAt).toLocaleString()}</td>
                  <td className="muted">{s.durationS == null ? "–" : fmtDuration(s.durationS)}</td>
                  <td>{s.styleName ?? <span className="muted">None chosen</span>}</td>
                  <td>{s.colorHex ? <span className="swatchrow"><i className="swatch" style={{ background: s.colorHex }} aria-hidden="true" /><span title={s.colorHex}>{colorName(s.colorHex)}</span></span> : <span className="muted">–</span>}</td>
                  <td>{s.printed ? "Yes" : <span className="muted">No</span>}</td>
                  <td>{s.sentToPhone ? "Yes" : <span className="muted">No</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!r.loading && total === 0 && <Empty>{from || to ? "No sessions in these dates." : "No sessions recorded yet."}</Empty>}
        </div>
        <Pager page={page} pages={pages} total={total} size={PAGE_SIZE} noun="sessions" setPage={setPage} />
      </section>
    </>
  );
}
