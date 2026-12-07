import { useState } from "react";
import { useAuth, useLoad } from "../api/context";
import { busyTimes, daysAgo, funnel, popularColors, popularStyles } from "../api/insights";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote } from "../components/ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

export function Insights() {
  const { api } = useAuth();
  const [period, setPeriod] = useState(30);
  const r = useLoad(() => api.allSessions({ from: daysAgo(period - 1) }), [api, period]);
  const rows = r.data ?? [];
  const styles = useLoad(() => api.styles(), [api]);
  const [audience, setAudience] = useState<"all" | "MEN" | "WOMEN">("all");
  const times = busyTimes(rows);
  return (
    <>
      <TopBar title="Insights" subtitle="What customers choose and when they come. Counts only, no personal data.">
        <label className="inline">Period <select value={period} onChange={(e) => setPeriod(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>
      </TopBar>
      <ErrorNote message={r.error} retry={r.reload} />
      {!r.loading && rows.length === 0 && <Empty>No sessions in this period.</Empty>}
      {rows.length > 0 && (
        <div className="cols">
          <section className="card grow2" aria-labelledby="funnel-h">
            <h2 id="funnel-h">From start to finish</h2>
            <Ranks items={funnel(rows).map(([label, n]) => ({ label, n, note: `${n} · ${Math.round((n / rows.length) * 100)}%` }))} max={rows.length} />
          </section>
          <section className="card grow2" aria-labelledby="styles-h">
            <div className="cardhead">
              <h2 id="styles-h">Popular hairstyles</h2>
              <div className="tabs" role="tablist" aria-label="Styles for">
                {([["all", "All"], ["MEN", "Men"], ["WOMEN", "Women"]] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={audience === k} className="tab" onClick={() => setAudience(k)}>{label}</button>)}
              </div>
            </div>
            <ErrorNote message={styles.error} retry={styles.reload} />
            <Ranks items={popularStyles(rows, styles.data ?? [], audience).map((x) => ({ label: x.name, n: x.uses, note: String(x.uses) }))} />
            {audience !== "all" && <p className="sub">Includes unisex styles.</p>}
          </section>
          <section className="card grow2" aria-labelledby="colors-h">
            <h2 id="colors-h">Popular colors</h2>
            <Ranks items={popularColors(rows).map((c) => ({ label: c.name, n: c.uses, note: String(c.uses), hex: c.hex }))} />
          </section>
          <section className="card grow2" aria-labelledby="hours-h">
            <h2 id="hours-h">Busiest hours</h2>
            <Ranks items={times.hours.map((n, h) => ({ label: hourLabel(h), n, note: String(n) })).filter((x) => x.n > 0)} />
          </section>
          <section className="card grow2" aria-labelledby="days-h">
            <h2 id="days-h">Busiest days</h2>
            <Ranks items={times.days.map((n, d) => ({ label: WEEKDAYS[d], n, note: String(n) }))} />
          </section>
        </div>
      )}
    </>
  );
}

function Ranks({ items, max }: { items: Array<{ label: string; n: number; note: string; hex?: string }>; max?: number }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.n));
  if (!items.length) return <Empty>Nothing yet.</Empty>;
  return (
    <ul className="ranks">
      {items.map((i) => (
        <li key={i.label}>
          <div className="rankhead"><span className="swatchrow">{i.hex && <i className="swatch" style={{ background: i.hex }} aria-hidden="true" />}{i.label}</span><span className="muted">{i.note}</span></div>
          <div className="track"><div className="fill" style={{ width: `${(i.n / top) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
