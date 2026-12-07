import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { daily, dayLabels, dayOf, daysAgo, periodStats, popularStyles, previewSummary } from "../api/insights";
import { needsAttention, type FleetKiosk } from "../api/types";
import { AreaChart, BarList, Delta, DonutChart, SegmentBar, StatTile } from "../components/charts";
import { AddKioskModal, PushUpdateModal } from "../components/KioskModals";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, StatusBadge, fmtDuration, relTime, useAction } from "../components/ui";

type Tab = "all" | "online" | "attention";
const RANGES = [[7, "7 days"], [30, "30 days"], [90, "90 days"]] as const;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function Overview() {
  const { api, canEdit } = useAuth();
  const [range, setRange] = useState<number>(7);
  const stats = useLoad(() => api.overview(), [api], 15_000);
  const fleet = useLoad(() => api.fleet(), [api], 15_000);
  // This period and the one before it, so every number can show its change.
  const rows = useLoad(() => api.allSessions({ from: daysAgo(range * 2 - 1) }), [api, range], 60_000);
  const alerts = useLoad(() => api.alerts(), [api], 15_000);
  const [tab, setTab] = useState<Tab>("all");
  const [modal, setModal] = useState<"add" | "push" | null>(null);
  const { run } = useAction();

  const all = rows.data ?? [];
  const start = daysAgo(range - 1), prevStart = daysAgo(range * 2 - 1);
  const cur = all.filter((r) => dayOf(new Date(r.startedAt)) >= start);
  const prev = all.filter((r) => { const d = dayOf(new Date(r.startedAt)); return d >= prevStart && d < start; });
  const now = periodStats(cur), before = periodStats(prev);
  const days = daily(cur, range);
  const vs = `vs previous ${range} days`;
  const top = popularStyles(cur, [], "all", 5);

  const list = useMemo(() => fleet.data ?? [], [fleet.data]);
  const shown = useMemo(() => list.filter((k) => (tab === "all" ? true : tab === "online" ? k.status === "online" || k.status === "updating" : needsAttention(k))), [list, tab]);
  const paged = usePaged(shown);
  const alertPage = usePaged(alerts.data ?? []);
  const o = stats.data;
  const refreshAll = () => { void stats.reload(); void fleet.reload(); void alerts.reload(); };
  const count = (s: FleetKiosk["status"]) => list.filter((k) => k.status === s).length;
  const versions = useMemo(() => {
    const m = new Map<string, number>();
    for (const k of list) m.set(k.version ?? "Unknown", (m.get(k.version ?? "Unknown") ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value }));
  }, [list]);
  const sites = useMemo(() => {
    const m = new Map<string, { online: number; total: number }>();
    for (const k of list) { const key = k.site || "No site"; const x = m.get(key) ?? { online: 0, total: 0 }; x.total++; if (k.status !== "offline") x.online++; m.set(key, x); }
    return [...m].map(([site, x]) => ({ site, ...x })).sort((a, b) => b.total - a.total || a.site.localeCompare(b.site)).slice(0, 8);
  }, [list]);

  return (
    <>
      <TopBar title="Overview" subtitle="How the kiosks are doing and what customers choose.">
        {o?.isSample && <span className="chip">Sample data</span>}
        {canEdit && <Button variant="secondary" auto onClick={() => setModal("add")}>Add kiosk</Button>}
        {canEdit && <Button auto onClick={() => setModal("push")}>Push update</Button>}
      </TopBar>
      <ErrorNote message={stats.error ?? rows.error} retry={() => { void stats.reload(); void rows.reload(); }} />
      <Warnings />

      <div className="filterbar">
        <div className="segmented" role="radiogroup" aria-label="Period">
          {RANGES.map(([d, label]) => <button key={d} type="button" role="radio" aria-checked={range === d} onClick={() => setRange(d)}><span className="hide-sm">Last </span>{label}</button>)}
        </div>
        <span className="muted small">{dayLabels(start, 30).full} to today</span>
      </div>

      <div className="kpis" data-loading={rows.loading}>
        <StatTile label="Sessions" value={now.sessions.toLocaleString("en")} trend={days.map((d) => d.sessions)}>
          <Delta now={now.sessions} before={before.sessions} vs={vs} />
        </StatTile>
        <StatTile label="Prints" value={now.prints.toLocaleString("en")} trend={days.map((d) => d.prints)}>
          <Delta now={now.prints} before={before.prints} vs={vs} />
        </StatTile>
        <StatTile label="Conversion" value={pct(now.conversion)} trend={days.map((d) => (d.sessions ? d.converted / d.sessions : 0))}>
          <Delta now={now.conversion} before={before.conversion} vs={vs} points />
        </StatTile>
        <StatTile label="Kiosks online" value={o ? <>{o.kiosksOnline} <small>/ {o.kiosksTotal}</small></> : "–"}>
          <span className={o?.needsAttention ? "delta" : "muted"} data-tone={o?.needsAttention ? "bad" : undefined}>{o ? (o.needsAttention ? `${o.needsAttention} need${o.needsAttention === 1 ? "s" : ""} attention` : "All healthy") : ""}</span>
        </StatTile>
      </div>

      <div className="cols">
        <section className="card grow2" aria-labelledby="trend-h">
          <div className="cardhead">
            <div><h2 id="trend-h">Sessions over time</h2><p className="sub">Each day's kiosk sessions. Hover or use the arrow keys for a day.</p></div>
            <dl className="minifacts">
              <div><dt>Avg. session</dt><dd>{fmtDuration(now.avgS)}</dd></div>
              <div><dt>Busiest day</dt><dd>{days.some((d) => d.sessions) ? dayLabels(days.reduce((a, b) => (b.sessions > a.sessions ? b : a)).day, 30).full : "–"}</dd></div>
            </dl>
          </div>
          <AreaChart name="Sessions per day" noun="sessions" data={days.map((d) => ({ ...dayLabels(d.day, range), value: d.sessions }))} />
        </section>
        <section className="card stackcol" aria-labelledby="pop-h">
          <div><h2 id="pop-h">Popular hairstyles</h2><p className="sub">Most chosen in the last {range} days.</p></div>
          {!rows.loading && top.length === 0 && <Empty>No styles chosen yet.</Empty>}
          <ol className="ranks">
            {top.map((p, i) => (
              <li key={p.name}>
                <div className="rankhead"><span><span className="rank">{i + 1}</span>{p.name}</span><span className="num">{p.uses.toLocaleString("en")} <small>{pct(p.uses / Math.max(1, now.sessions))}</small></span></div>
                <div className="track"><div className="fill" style={{ width: `${(p.uses / top[0].uses) * 100}%` }} /></div>
              </li>
            ))}
          </ol>
          <Link to="/insights" className="rowlink small">See all insights</Link>
        </section>
      </div>

      <div className="cols">
        <section className="card grow2" aria-labelledby="fleet-h">
          <div className="cardhead">
            <h2 id="fleet-h">Kiosk fleet</h2>
            <div className="tabs" role="tablist" aria-label="Filter kiosks">
              {([["all", "All"], ["online", "Online"], ["attention", "Needs attention"]] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className="tab" onClick={() => { setTab(k); paged.setPage(0); }}>{label}</button>
              ))}
            </div>
          </div>
          {list.length > 0 && <SegmentBar name="Fleet status" parts={[{ label: "Online", value: count("online"), tone: "ok" }, { label: "Updating", value: count("updating"), tone: "info" }, { label: "Offline", value: count("offline"), tone: "warn" }]} />}
          <ErrorNote message={fleet.error} retry={fleet.reload} />
          <div className="tablewrap">
            <table className="table">
              <thead><tr><th>Kiosk</th><th>Status</th><th>Last seen</th><th>Version</th><th><span className="sr">Action</span></th></tr></thead>
              <tbody>
                {paged.rows.map((k: FleetKiosk) => (
                  <tr key={k.id}>
                    <td><strong>{k.name}</strong><small>{k.site}</small></td>
                    <td><StatusBadge status={k.status} /></td>
                    <td className="muted">{relTime(k.lastSeenAt)}</td>
                    <td className="muted">{k.version ?? "–"}</td>
                    <td><Button variant="secondary" auto disabled={!canEdit} aria-label={`Restart ${k.name}`} onClick={() => run(() => api.sendCommand(k.id, "restart"), `Restart sent to ${k.name}`)}>Restart</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!fleet.loading && shown.length === 0 && <Empty>{tab === "attention" ? "Nothing needs attention." : "No kiosks to show."}</Empty>}
          </div>
          <Pager {...paged} noun="kiosks" />
        </section>
        <div className="stackcol sidecards">
          <section className="card" aria-labelledby="health-h">
            <div><h2 id="health-h">Fleet health</h2><p className="sub">Every kiosk right now.</p></div>
            <DonutChart name="Kiosks by status" noun="kiosks" parts={[{ label: "Online", value: count("online"), tone: "ok" }, { label: "Updating", value: count("updating"), tone: "info" }, { label: "Offline", value: count("offline"), tone: "warn" }]} size={140} />
          </section>
          <section className="card" aria-labelledby="al-h">
            <div className="cardhead"><h2 id="al-h">Alerts</h2>{(alerts.data?.length ?? 0) > 0 && <span className="chip">{alerts.data!.length}</span>}</div>
            <ErrorNote message={alerts.error} retry={alerts.reload} />
            {alerts.data && alerts.data.length === 0 && <Empty>All clear. No alerts.</Empty>}
            <ul className="alerts scroll" tabIndex={0} aria-label="Alert list">
              {alertPage.rows.map((a, i) => (
                <li key={`${a.kioskId}-${a.kind}-${i}`}><span className="dot" data-status={a.kind === "update" ? "updating" : "offline"} aria-hidden="true" /><div><strong>{a.kioskName}</strong><small>{a.message}</small></div></li>
              ))}
            </ul>
            <Pager {...alertPage} noun="alerts" />
          </section>
          <section className="card" aria-labelledby="ver-h">
            <div><h2 id="ver-h">Versions in use</h2><p className="sub">Kiosks on each app version.</p></div>
            {versions.length ? <BarList name="Kiosks by version" noun="kiosks" items={versions} /> : <Empty>No kiosks yet.</Empty>}
          </section>
          <section className="card grow" aria-labelledby="site-h">
            <div><h2 id="site-h">Sites</h2><p className="sub">Kiosks online at each location.</p></div>
            <ul className="sites">
              {sites.map((s) => (
                <li key={s.site}>
                  <span className="sitename">{s.site}</span>
                  <span className="sitebar" aria-hidden="true"><span style={{ width: `${(s.online / s.total) * 100}%` }} /></span>
                  <span className="num">{s.online}<small>/ {s.total} online</small></span>
                </li>
              ))}
            </ul>
            {list.length === 0 && <Empty>No kiosks yet.</Empty>}
          </section>
        </div>
      </div>
      {modal === "add" && <AddKioskModal onClose={() => setModal(null)} onAdded={refreshAll} />}
      {modal === "push" && <PushUpdateModal onClose={() => { setModal(null); refreshAll(); }} />}
    </>
  );
}

/** Breakage first: previews that failed today. */
function Warnings() {
  const { api } = useAuth();
  const today = useLoad(() => api.previewStats(dayOf(new Date())), [api], 60_000);
  const p = previewSummary(today.data ?? []);
  if (!p.failed) return null;
  return (
    <section className="card warnbox" role="alert" aria-label="Warnings">
      <p>{p.failed} of {p.ok + p.failed} previews failed today, mostly: {p.reasons[0].label}. <Link to="/usage" className="rowlink">See details</Link></p>
    </section>
  );
}
