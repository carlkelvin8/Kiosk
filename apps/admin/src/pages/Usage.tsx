import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { dayLabels, daysAgo, downloadCsv, previewSummary, toCsv } from "../api/insights";
import { countImages, creditLevel } from "../api/types";
import { AreaChart, SegmentBar, StatTile } from "../components/charts";
import { Pager, usePaged } from "../components/Pager";
import { CREDITS_CHANGED, TopBar } from "../components/Shell";
import { Empty, ErrorNote, useAction } from "../components/ui";

export function Usage() {
  const { api, canEdit } = useAuth();
  const u = useLoad(() => api.usage(), [api], 30_000);
  const al = useLoad(() => api.allowance(), [api], 30_000);
  const { run, busy } = useAction();
  const [reload, setReload] = useState("100");
  const days = usePaged(u.data ?? []);
  const [period, setPeriod] = useState(7);
  const stats = useLoad(() => api.previewStats(daysAgo(period - 1)), [api, period], 30_000);
  const results = previewSummary(stats.data ?? []);
  const kioskPage = usePaged(results.kiosks);
  const exportDays = () => downloadCsv("ai-usage.csv", toCsv(["Day", "Images"], (u.data ?? []).map((d) => [d.day, d.images])));
  // Last 30 days, oldest first, with empty days as zero.
  const byDay = new Map((u.data ?? []).map((d) => [d.day, d.images]));
  const trend = Array.from({ length: 30 }, (_, i) => daysAgo(29 - i)).map((day) => ({ ...dayLabels(day, 30), value: byDay.get(day) ?? 0 }));
  const n = u.data ? countImages(u.data, daysAgo(0)) : null;

  return (
    <>
      <TopBar title="Usage" subtitle="How many AI images the kiosks have made. Days follow Philippine time." />
      <ErrorNote message={u.error} retry={u.reload} />
      {n && (
        <div className="kpis">
          <StatTile label="Images today" value={n.today.toLocaleString("en")} trend={trend.slice(-14).map((d) => d.value)} />
          <StatTile label="Images this month" value={n.month.toLocaleString("en")} />
          <StatTile label="Images generated" value={n.total.toLocaleString("en")}><span className="muted">All recorded days</span></StatTile>
          <StatTile label="Preview success" value={results.ok + results.failed ? `${Math.round((results.ok / (results.ok + results.failed)) * 100)}%` : "–"}><span className="muted">Last {period === 1 ? "day" : `${period} days`}</span></StatTile>
        </div>
      )}
      {al.data && (() => {
        const { used, monthlyLimit, reloaded, allowance } = al.data; const left = Math.max(0, allowance - used);
        const level = creditLevel(used, allowance); const pct = allowance > 0 ? Math.min(100, Math.round((used / allowance) * 100)) : 0;
        const n = Number(reload);
        return (
          <section className="card" aria-labelledby="allow-h" id="reload">
            <div><h2 id="allow-h">AI credits this month</h2><p className="sub">{monthlyLimit.toLocaleString("en")} images a month{reloaded ? ` + ${reloaded.toLocaleString("en")} reloaded` : ""}. At 100% the kiosks stop AI previews until credits are reloaded.</p></div>
            <div className="allowbar" data-level={level} role="progressbar" aria-label="AI images used this month" aria-valuemin={0} aria-valuemax={allowance} aria-valuenow={used}><i style={{ width: `${pct}%` }} /></div>
            <p><strong>{used.toLocaleString("en")} of {allowance.toLocaleString("en")}</strong> used · {left.toLocaleString("en")} left</p>
            {canEdit && (
              <form className="btnrow" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api.addReload(n); await al.reload(); window.dispatchEvent(new Event(CREDITS_CHANGED)); }, `Added ${n.toLocaleString("en")} AI images`); }}>
                <label className="reloadfield">Reload images <input inputMode="numeric" value={reload} onChange={(e) => setReload(e.target.value)} aria-label="Images to add" /></label>
                <Button auto disabled={busy || !Number.isInteger(n) || n < 1 || n > 100000}>Reload credits</Button>
              </form>
            )}
          </section>
        );
      })()}
      {u.data && (
        <section className="card" aria-labelledby="trend-h">
          <div><h2 id="trend-h">Images per day</h2><p className="sub">AI previews made in the last 30 days.</p></div>
          <AreaChart name="Images per day" noun="images" data={trend} />
        </section>
      )}
      <section className="card" aria-labelledby="res-h">
        <div className="cardhead">
          <h2 id="res-h">Preview results</h2>
          <div className="segmented" role="radiogroup" aria-label="Period">
            {([[1, "Today"], [7, "7 days"], [30, "30 days"]] as const).map(([d, label]) => <button key={d} type="button" role="radio" aria-checked={period === d} onClick={() => { setPeriod(d); kioskPage.setPage(0); }}>{label}</button>)}
          </div>
        </div>
        <ErrorNote message={stats.error} retry={stats.reload} />
        {results.ok + results.failed === 0 ? <Empty>No previews recorded in this period.</Empty> : (
          <>
            <SegmentBar name="Preview results" parts={[{ label: "Succeeded", value: results.ok, tone: "ok" }, { label: "Failed", value: results.failed, tone: "warn" }]} />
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
