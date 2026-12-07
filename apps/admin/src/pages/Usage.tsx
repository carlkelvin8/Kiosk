import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { daysAgo, downloadCsv, previewSummary, toCsv } from "../api/insights";
import { countImages } from "../api/types";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote } from "../components/ui";

export function Usage() {
  const { api } = useAuth();
  const u = useLoad(() => api.usage(), [api], 30_000);
  const days = usePaged(u.data ?? []);
  const [period, setPeriod] = useState(7);
  const stats = useLoad(() => api.previewStats(daysAgo(period - 1)), [api, period], 30_000);
  const results = previewSummary(stats.data ?? []);
  const kioskPage = usePaged(results.kiosks);
  const exportDays = () => downloadCsv("ai-usage.csv", toCsv(["Day", "Images"], (u.data ?? []).map((d) => [d.day, d.images])));
  const n = u.data ? countImages(u.data, new Date().toISOString().slice(0, 10)) : null;

  return (
    <>
      <TopBar title="Usage" subtitle="How many AI images the kiosks have made." />
      <ErrorNote message={u.error} retry={u.reload} />
      {n && (
        <div className="kpis">
          <div className="kpi"><span className="muted">Images today</span><span className="big">{n.today}</span></div>
          <div className="kpi"><span className="muted">Images this month</span><span className="big">{n.month}</span></div>
          <div className="kpi"><span className="muted">Images generated</span><span className="big">{n.total}</span><span className="muted note">All recorded days</span></div>
        </div>
      )}
      <section className="card" aria-labelledby="res-h">
        <div className="cardhead">
          <h2 id="res-h">Preview results</h2>
          <label className="inline">Period <select value={period} onChange={(e) => { setPeriod(Number(e.target.value)); kioskPage.setPage(0); }}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></label>
        </div>
        <ErrorNote message={stats.error} retry={stats.reload} />
        {results.ok + results.failed === 0 ? <Empty>No previews recorded in this period.</Empty> : (
          <>
            <p>{results.ok} succeeded, {results.failed} failed ({Math.round((results.ok / (results.ok + results.failed)) * 100)}% success).</p>
            {results.reasons.length > 0 && <ul className="checklist">{results.reasons.map((r) => <li key={r.code}><strong>{r.n}</strong> · {r.label}</li>)}</ul>}
            <div className="tablewrap"><table className="table"><thead><tr><th>Kiosk</th><th>Succeeded</th><th>Failed</th></tr></thead>
              <tbody>{kioskPage.rows.map((k) => <tr key={k.id}><td><strong>{k.name}</strong></td><td>{k.ok}</td><td>{k.failed}</td></tr>)}</tbody></table></div>
            <Pager {...kioskPage} noun="kiosks" />
          </>
        )}
      </section>
      {u.data && (
        <section className="card" aria-labelledby="daily-h">
          <div className="cardhead"><h2 id="daily-h">Daily generations</h2><Button variant="secondary" auto disabled={!u.data.length} onClick={exportDays}>Export CSV</Button></div>
          {u.data.length === 0 ? <Empty>No images generated yet.</Empty> : (
            <div className="tablewrap"><table className="table"><thead><tr><th>Day</th><th>Images</th></tr></thead>
              <tbody>{days.rows.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.images}</td></tr>)}</tbody></table></div>
          )}
          <Pager {...days} noun="days" />
        </section>
      )}
    </>
  );
}
