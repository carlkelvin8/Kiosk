import { useState } from "react";
import { useAuth, useLoad } from "../api/context";
import { busyTimes, daysAgo, funnel, popularColors, popularStyles } from "../api/insights";
import { ColumnChart } from "../components/charts";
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
      <TopBar title="Insights" subtitle="What customers choose and when they come. Counts only, no personal data." />
      <div className="filterbar">
        <div className="segmented" role="radiogroup" aria-label="Period">
          {[7, 30, 90].map((d) => <button key={d} type="button" role="radio" aria-checked={period === d} onClick={() => setPeriod(d)}><span className="hide-sm">Last </span>{d} days</button>)}
        </div>
      </div>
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
            <p className="sub">Sessions started in each hour of the day.</p>
            <ColumnChart name="Sessions by hour" noun="sessions" data={times.hours.map((n, h) => ({ label: h % 3 === 0 ? hourLabel(h).replace(" ", "") : "", full: `${hourLabel(h)} to ${hourLabel((h + 1) % 24)}`, value: n }))} />
          </section>
          <section className="card grow2" aria-labelledby="days-h">
            <h2 id="days-h">Busiest days</h2>
            <p className="sub">Sessions by day of the week.</p>
            <ColumnChart name="Sessions by weekday" noun="sessions" data={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WEEKDAYS[d], full: WEEKDAYS[d], value: times.days[d] }))} />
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
