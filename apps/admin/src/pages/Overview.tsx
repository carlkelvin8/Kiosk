import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { dayOf, previewSummary } from "../api/insights";
import { needsAttention, summarizeUsage, type FleetKiosk } from "../api/types";
import { AddKioskModal, PushUpdateModal } from "../components/KioskModals";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, StatusBadge, fmtDuration, relTime, useAction } from "../components/ui";

type Tab = "all" | "online" | "attention";

export function Overview() {
  const { api, canEdit } = useAuth();
  const stats = useLoad(() => api.overview(), [api], 15_000);
  const fleet = useLoad(() => api.fleet(), [api], 15_000);
  const days = useLoad(() => api.sessionsByDay(7), [api], 60_000);
  const popular = useLoad(() => api.popular(5), [api], 60_000);
  const alerts = useLoad(() => api.alerts(), [api], 15_000);
  const [tab, setTab] = useState<Tab>("all");
  const [modal, setModal] = useState<"add" | "push" | null>(null);
  const { run } = useAction();

  const rows = useMemo(() => (fleet.data ?? []).filter((k) => (tab === "all" ? true : tab === "online" ? k.status === "online" || k.status === "updating" : needsAttention(k))), [fleet.data, tab]);
  const paged = usePaged(rows);
  const alertPage = usePaged(alerts.data ?? []);
  const o = stats.data;
  const refreshAll = () => { void stats.reload(); void fleet.reload(); void alerts.reload(); };

  return (
    <>
      <TopBar title="Overview" subtitle="Fleet status and activity across all kiosks.">
        {o?.isSample && <span className="chip">Sample data</span>}
        {canEdit && <Button variant="secondary" auto onClick={() => setModal("add")}>Add kiosk</Button>}
        {canEdit && <Button auto onClick={() => setModal("push")}>Push update</Button>}
      </TopBar>
      <ErrorNote message={stats.error} retry={stats.reload} />

      <Warnings />

      <div className="kpis">
        <Kpi label="Kiosks online" note={o ? (o.needsAttention ? `${o.needsAttention} need${o.needsAttention === 1 ? "s" : ""} attention` : "All healthy") : ""}>
          {o ? <>{o.kiosksOnline} <small>/ {o.kiosksTotal}</small></> : "–"}
        </Kpi>
        <Kpi label="Sessions today" note="Started at any kiosk">{o ? o.sessionsToday : "–"}</Kpi>
        <Kpi label="Prints today" note="From the result screen">{o ? o.printsToday : "–"}</Kpi>
        <Kpi label="Avg. session" note="Start to finish">{o ? fmtDuration(o.avgSessionS) : "–"}</Kpi>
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
            {!fleet.loading && rows.length === 0 && <Empty>{tab === "attention" ? "Nothing needs attention." : "No kiosks to show."}</Empty>}
          </div>
          <Pager {...paged} noun="kiosks" />
        </section>

        <div className="stackcol">
          <section className="card" aria-labelledby="days-h">
            <h2 id="days-h">Sessions, last 7 days</h2>
            <ErrorNote message={days.error} retry={days.reload} />
            <Bars data={days.data ?? []} />
          </section>
          <section className="card" aria-labelledby="pop-h">
            <h2 id="pop-h">Popular hairstyles</h2>
            <ErrorNote message={popular.error} retry={popular.reload} />
            {popular.data && popular.data.length === 0 && <Empty>No sessions yet.</Empty>}
            <ol className="ranks">
              {(popular.data ?? []).map((p, i, all) => (
                <li key={p.styleId}>
                  <div className="rankhead"><span>{p.name}</span><span className="muted">#{i + 1} · {p.uses}</span></div>
                  <div className="track"><div className="fill" style={{ width: `${(p.uses / all[0].uses) * 100}%` }} /></div>
                </li>
              ))}
            </ol>
          </section>
          <section className="card" aria-labelledby="al-h">
            <h2 id="al-h">Alerts</h2>
            <ErrorNote message={alerts.error} retry={alerts.reload} />
            {alerts.data && alerts.data.length === 0 && <Empty>All clear. No alerts.</Empty>}
            <ul className="alerts scroll" tabIndex={0} aria-label="Alert list">
              {alertPage.rows.map((a, i) => (
                <li key={`${a.kioskId}-${a.kind}-${i}`}><span className="dot" data-status={a.kind === "update" ? "updating" : "offline"} aria-hidden="true" /><div><strong>{a.kioskName}</strong><small>{a.message}</small></div></li>
              ))}
            </ul>
            <Pager {...alertPage} noun="alerts" />
          </section>
        </div>
      </div>
      {modal === "add" && <AddKioskModal onClose={() => setModal(null)} onAdded={refreshAll} />}
      {modal === "push" && <PushUpdateModal onClose={() => { setModal(null); refreshAll(); }} />}
    </>
  );
}

/** Money and breakage first: low AI credit, and previews that failed today. */
function Warnings() {
  const { api } = useAuth();
  const usage = useLoad(() => api.usage(), [api], 60_000);
  const today = useLoad(() => api.previewStats(dayOf(new Date())), [api], 60_000);
  const budget = usage.data ? summarizeUsage(usage.data, new Date().toISOString().slice(0, 10)) : null;
  const p = previewSummary(today.data ?? []);
  const low = budget && (budget.level === "low" || budget.level === "empty");
  if (!low && !p.failed) return null;
  return (
    <section className="card warnbox" role="alert" aria-label="Warnings">
      {low && <p>{budget.level === "empty" ? "AI budget is used up." : `AI credit is running low: about $${budget.remaining.toFixed(2)} left.`} <Link to="/usage" className="rowlink">Open Usage</Link></p>}
      {p.failed > 0 && <p>{p.failed} of {p.ok + p.failed} previews failed today, mostly: {p.reasons[0].label}. <Link to="/usage" className="rowlink">See details</Link></p>}
    </section>
  );
}

function Kpi({ label, note, children }: { label: string; note: string; children: React.ReactNode }) {
  return <div className="kpi"><span className="muted">{label}</span><span className="big">{children}</span><span className="muted note">{note}</span></div>;
}

/** Plain-CSS bar chart. Today (the last bar) is highlighted. */
export function Bars({ data }: { data: Array<{ day: string; sessions: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.sessions));
  return (
    <ul className="bars" aria-label="Sessions per day">
      {data.map((d, i) => {
        const [y, m, day] = d.day.split("-").map(Number);
        const label = new Date(y, m - 1, day).toLocaleDateString("en", { weekday: "short" });
        const today = i === data.length - 1;
        return (
          <li key={d.day} aria-label={`${label}${today ? " (today)" : ""}: ${d.sessions} sessions`}>
            <span className="barnum">{d.sessions}</span>
            <div className="bar" data-today={today} style={{ height: `${Math.max(4, (d.sessions / max) * 110)}px` }} />
            <span className="barlab" data-today={today}>{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
