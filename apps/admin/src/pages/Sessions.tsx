import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, fmtDuration } from "../components/ui";

const PAGE = 20;

export function Sessions() {
  const { api } = useAuth();
  const [page, setPage] = useState(0);
  const r = useLoad(() => api.sessions(page, PAGE), [api, page]);
  const total = r.data?.total ?? 0; const pages = Math.max(1, Math.ceil(total / PAGE));
  return (
    <>
      <TopBar title="Sessions" subtitle="Anonymous usage events. No photos and no personal data are ever recorded." />
      <ErrorNote message={r.error} retry={r.reload} />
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
                  <td>{s.colorHex ? <span className="swatchrow"><i className="swatch" style={{ background: s.colorHex }} aria-hidden="true" />{s.colorHex}</span> : <span className="muted">–</span>}</td>
                  <td>{s.printed ? "Yes" : <span className="muted">No</span>}</td>
                  <td>{s.sentToPhone ? "Yes" : <span className="muted">No</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!r.loading && total === 0 && <Empty>No sessions recorded yet.</Empty>}
        </div>
        <nav className="pager" aria-label="Pagination">
          <Button variant="secondary" auto disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="muted" aria-live="polite">Page {page + 1} of {pages} · {total} sessions</span>
          <Button variant="secondary" auto disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </nav>
      </section>
    </>
  );
}
