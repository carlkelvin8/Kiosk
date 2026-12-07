import { useState } from "react";
import { useAuth, useLoad } from "../api/context";
import { audienceSplit, busyTimes, daily, dayLabels, daysAgo, funnel, periodStats, popularColors, popularStyles, takeaway, weekHours } from "../api/insights";
import { BarList, ColumnChart, DonutChart, Heatmap, LineChart, StatTile } from "../components/charts";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, fmtDuration } from "../components/ui";

const WEEK = [["Mon", "Monday"], ["Tue", "Tuesday"], ["Wed", "Wednesday"], ["Thu", "Thursday"], ["Fri", "Friday"], ["Sat", "Saturday"], ["Sun", "Sunday"]] as const;
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "0%");

export function Insights() {
  const { api } = useAuth();
  const [period, setPeriod] = useState(30);
  const r = useLoad(() => api.allSessions({ from: daysAgo(period - 1) }), [api, period]);
  const rows = r.data ?? [];
  const styles = useLoad(() => api.styles(), [api]);
  const [audience, setAudience] = useState<"all" | "MEN" | "WOMEN">("all");

  const stats = periodStats(rows);
  const days = daily(rows, period);
  const steps = funnel(rows);
  const chose = steps[1][1];
  const who = audienceSplit(rows, styles.data ?? []);
  const kept = takeaway(rows);
  const times = busyTimes(rows);
  const grid = weekHours(rows);
  const top = popularStyles(rows, styles.data ?? [], audience, 8);
  const peakHour = times.hours.reduce((b, n, h) => (n > times.hours[b] ? h : b), 0);

  return (
    <>
      <TopBar title="Insights" subtitle="What customers choose and when they come. Counts only, no personal data." />
      <div className="filterbar">
        <div className="segmented" role="radiogroup" aria-label="Period">
          {[7, 30, 90].map((d) => <button key={d} type="button" role="radio" aria-checked={period === d} onClick={() => setPeriod(d)}><span className="hide-sm">Last </span>{d} days</button>)}
        </div>
        <span className="muted small">{rows.length.toLocaleString("en")} sessions in this period</span>
      </div>
      <ErrorNote message={r.error} retry={r.reload} />
      {!r.loading && rows.length === 0 && <Empty>No sessions in this period.</Empty>}
      {rows.length > 0 && (
        <>
          <div className="kpis">
            <StatTile label="Sessions" value={stats.sessions.toLocaleString("en")} trend={days.map((d) => d.sessions)}><span className="muted">{Math.round(stats.sessions / period)} a day on average</span></StatTile>
            <StatTile label="Chose a style" value={pct(chose, rows.length)}><span className="muted">{chose.toLocaleString("en")} of {rows.length.toLocaleString("en")} sessions</span></StatTile>
            <StatTile label="Kept their look" value={pct(rows.length - kept.none, rows.length)} trend={days.map((d) => (d.sessions ? d.converted / d.sessions : 0))}><span className="muted">Printed or sent to phone</span></StatTile>
            <StatTile label="Busiest hour" value={hourLabel(peakHour)}><span className="muted">Avg. session {fmtDuration(stats.avgS)}</span></StatTile>
          </div>

          <div className="cols">
            <section className="card grow2" aria-labelledby="trend-h">
              <div><h2 id="trend-h">Sessions and conversions</h2><p className="sub">Every session, and the ones where the customer printed or sent their look to a phone.</p></div>
              <LineChart name="Sessions and conversions per day" noun="" labels={days.map((d) => dayLabels(d.day, period))}
                series={[{ name: "Sessions", values: days.map((d) => d.sessions), slot: 1 }, { name: "Converted", values: days.map((d) => d.converted), slot: 2 }]} />
            </section>
            <section className="card stackcol" aria-labelledby="who-h">
              <div><h2 id="who-h">Who it's for</h2><p className="sub">Styles chosen, by men's, women's and unisex styles.</p></div>
              <DonutChart name="Styles chosen by audience" noun="styles chosen" parts={[{ label: "Men", value: who.MEN, slot: 1 }, { label: "Women", value: who.WOMEN, slot: 2 }, { label: "Unisex", value: who.UNISEX, slot: 3 }]} />
            </section>
          </div>

          <div className="cols">
            <section className="card grow2" aria-labelledby="styles-h">
              <div className="cardhead">
                <div><h2 id="styles-h">Popular hairstyles</h2><p className="sub">{audience === "all" ? "Top 8 of all styles." : "Top 8, including unisex styles."}</p></div>
                <div className="tabs" role="tablist" aria-label="Styles for">
                  {([["all", "All"], ["MEN", "Men"], ["WOMEN", "Women"]] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={audience === k} className="tab" onClick={() => setAudience(k)}>{label}</button>)}
                </div>
              </div>
              <ErrorNote message={styles.error} retry={styles.reload} />
              {top.length ? <BarList name="Popular hairstyles" noun="sessions" items={top.map((x) => ({ label: x.name, value: x.uses, rank: true, note: `${x.uses} · ${pct(x.uses, chose)}` }))} /> : <Empty>Nothing yet.</Empty>}
            </section>
            <section className="card stackcol" aria-labelledby="kept-h">
              <div><h2 id="kept-h">How they kept it</h2><p className="sub">What customers did with their new look.</p></div>
              <DonutChart name="How customers kept their look" noun="sessions" center={pct(rows.length - kept.none, rows.length)}
                parts={[{ label: "Printed", value: kept.print, slot: 1 }, { label: "Sent to phone", value: kept.phone, slot: 2 }, { label: "Both", value: kept.both, slot: 3 }, { label: "Didn't keep", value: kept.none, slot: 4 }]} />
            </section>
          </div>

          <section className="card" aria-labelledby="heat-h">
            <div className="cardhead">
              <div><h2 id="heat-h">When customers come</h2><p className="sub">Sessions by day of the week and hour. Darker means busier.</p></div>
              <dl className="minifacts">
                <div><dt>Busiest hour</dt><dd>{hourLabel(peakHour)}</dd></div>
                <div><dt>Busiest day</dt><dd>{WEEK[grid.map((r) => r.reduce((a, b) => a + b, 0)).reduce((b, n, i, all) => (n > all[b] ? i : b), 0)][1]}</dd></div>
              </dl>
            </div>
            <Heatmap name="Sessions by weekday and hour" noun="sessions" rows={grid.map((values, i) => ({ label: WEEK[i][0], full: WEEK[i][1], values }))}
              cols={Array.from({ length: 24 }, (_, h) => ({ label: hourLabel(h).replace(" ", "").toLowerCase(), full: `${hourLabel(h)} to ${hourLabel((h + 1) % 24)}` }))} />
          </section>

          <div className="cols">
            <section className="card grow2" aria-labelledby="hours-h">
              <h2 id="hours-h">Busiest hours</h2>
              <ColumnChart name="Sessions by hour" noun="sessions" data={times.hours.map((n, h) => ({ label: h % 3 === 0 ? `${h % 12 || 12}${h < 12 ? "a" : "p"}` : "", full: `${hourLabel(h)} to ${hourLabel((h + 1) % 24)}`, value: n }))} />
            </section>
            <section className="card stackcol" aria-labelledby="days-h">
              <h2 id="days-h">Busiest days</h2>
              <ColumnChart name="Sessions by weekday" noun="sessions" data={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WEEK[(d + 6) % 7][0], full: WEEK[(d + 6) % 7][1], value: times.days[d] }))} />
            </section>
          </div>

          <div className="cols">
            <section className="card grow2" aria-labelledby="funnel-h">
              <div><h2 id="funnel-h">From start to finish</h2><p className="sub">How many sessions reach each step.</p></div>
              <ol className="funnel">
                {steps.map(([label, n], i) => (
                  <li key={label}>
                    <div className="fstep" style={{ width: `${Math.max(8, (n / rows.length) * 100)}%` }}><span>{label}</span></div>
                    <span className="num"><strong>{n.toLocaleString("en")}</strong><small>{pct(n, rows.length)}</small>{i > 0 && <em>{pct(steps[i - 1][1] - n, steps[i - 1][1])} drop</em>}</span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="card stackcol" aria-labelledby="colors-h">
              <div><h2 id="colors-h">Popular colors</h2><p className="sub">Top 8 hair colors tried.</p></div>
              <BarList name="Popular colors" noun="sessions" items={popularColors(rows).map((c) => ({ label: c.name, value: c.uses, swatch: c.hex }))} />
            </section>
          </div>
        </>
      )}
    </>
  );
}
