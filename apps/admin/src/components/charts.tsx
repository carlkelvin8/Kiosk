import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/** One point or column: a short axis label, a full label for the tooltip, and the value. */
export interface Point { label: string; full: string; value: number }

const fmt = (n: number) => n.toLocaleString("en");

/** Rounds the top of the axis to a clean number and returns about four evenly spaced ticks. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Math.round(i * step * 1000) / 1000);
}

/** Tracks the width of the chart's box so the SVG draws at 1:1 (crisp hairlines, no stretched text). */
function useWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width > 0) setW(Math.round(e.contentRect.width)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

function Tooltip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  // Flip to the left of the pointer near the right edge so it never overflows the card.
  const right = x > w - 150;
  return <div className="charttip" role="status" style={{ left: x, top: y, transform: `translate(${right ? "calc(-100% - 12px)" : "12px"}, -50%)` }}>{children}</div>;
}

/** A visually hidden list with every value, so nothing depends on hovering the chart. */
function DataList({ data, name, noun, highlight }: { data: Point[]; name: string; noun: string; highlight?: number }) {
  return (
    <ul className="sr" aria-label={name}>
      {data.map((d, i) => <li key={d.full} aria-label={`${d.full}${i === highlight ? " (today)" : ""}: ${fmt(d.value)} ${noun}`}>{d.full}: {fmt(d.value)}</li>)}
    </ul>
  );
}

const PAD = { l: 44, r: 24, t: 16, b: 30 };

/** Single-series line with a soft area wash, a crosshair and a tooltip. Arrow keys move the crosshair too. */
export function AreaChart({ data, name, noun, height = 240, highlightLast = true }: { data: Point[]; name: string; noun: string; height?: number; highlightLast?: boolean }) {
  const { ref, w } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const n = data.length;
  const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)));
  const top = ticks[ticks.length - 1];
  const iw = Math.max(1, w - PAD.l - PAD.r), ih = height - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const area = n ? `${line}L${x(n - 1).toFixed(1)},${PAD.t + ih}L${x(0).toFixed(1)},${PAD.t + ih}Z` : "";
  const every = Math.max(1, Math.ceil(n / 7));
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = n <= 1 ? 0 : Math.round(((e.clientX - r.left - PAD.l) / iw) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setHover((h) => Math.min(n - 1, Math.max(0, (h ?? n - 1) + (e.key === "ArrowRight" ? 1 : -1))));
  };
  const h = hover === null ? null : data[hover];
  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label={`${name}. Use the arrow keys to read each day.`} tabIndex={0}
        onPointerMove={pick} onPointerLeave={() => setHover(null)} onFocus={() => setHover(n - 1)} onBlur={() => setHover(null)} onKeyDown={key}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} />
            <text className="tick" x={PAD.l - 10} y={y(t)} dy="0.35em" textAnchor="end">{fmt(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i % every === (n - 1) % every ? <text key={d.full} className="tick" x={x(i)} y={height - 8} textAnchor="middle">{d.label}</text> : null))}
        <path className="area" d={area} />
        <path className="line" d={line} />
        {h && hover !== null && <line className="cross" x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} />}
        {highlightLast && n > 0 && <circle className="enddot" cx={x(n - 1)} cy={y(data[n - 1].value)} r={4.5} />}
        {h && hover !== null && <circle className="hoverdot" cx={x(hover)} cy={y(h.value)} r={5} />}
      </svg>
      {h && hover !== null && <Tooltip x={x(hover)} y={y(h.value)} w={w}><strong>{fmt(h.value)}</strong><span>{noun} · {h.full}</span></Tooltip>}
      <DataList data={data} name={name} noun={noun} highlight={highlightLast ? n - 1 : undefined} />
    </div>
  );
}

/** Columns from one baseline (the caller leaves a label empty to skip it); each column's whole slot is its hover and focus target. The peak is labeled. */
export function ColumnChart({ data, name, noun, height = 220 }: { data: Point[]; name: string; noun: string; height?: number }) {
  const { ref, w } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const n = data.length;
  const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)));
  const top = ticks[ticks.length - 1];
  const iw = Math.max(1, w - PAD.l - PAD.r), ih = height - PAD.t - PAD.b;
  const slot = iw / Math.max(1, n);
  const bw = Math.min(24, Math.max(4, slot - 6));
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const col = (i: number, v: number) => {
    const x0 = PAD.l + i * slot + (slot - bw) / 2, y0 = y(v), base = PAD.t + ih, r = Math.min(4, bw / 2, base - y0);
    if (v <= 0) return "";
    // Rounded at the data end, square at the baseline.
    return `M${x0},${base}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${base}Z`;
  };
  const h = hover === null ? null : data[hover];
  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label={name} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} />
            <text className="tick" x={PAD.l - 10} y={y(t)} dy="0.35em" textAnchor="end">{fmt(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={d.full}>
            <path className="col" data-active={hover === i} d={col(i, d.value)} />
            {d.label && <text className="tick" x={PAD.l + i * slot + slot / 2} y={height - 8} textAnchor="middle">{d.label}</text>}
            <rect className="hit" x={PAD.l + i * slot} y={PAD.t} width={slot} height={ih} tabIndex={0} aria-label={`${d.full}: ${fmt(d.value)} ${noun}`}
              onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          </g>
        ))}
        {data[peak]?.value > 0 && <text className="peak" x={PAD.l + peak * slot + slot / 2} y={y(data[peak].value) - 8} textAnchor="middle">{fmt(data[peak].value)}</text>}
      </svg>
      {h && hover !== null && <Tooltip x={PAD.l + hover * slot + slot / 2} y={y(h.value)} w={w}><strong>{fmt(h.value)}</strong><span>{noun} · {h.full}</span></Tooltip>}
      <DataList data={data} name={name} noun={noun} />
    </div>
  );
}

/** A 12-to-30 point trend for a stat tile: muted line, today's point in the accent. */
export function Sparkline({ values }: { values: number[] }) {
  const W = 112, H = 36, n = values.length;
  if (n < 2) return null;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [3 + (i * (W - 6)) / (n - 1), H - 4 - (v / max) * (H - 8)]);
  return (
    <svg className="spark" width={W} height={H} aria-hidden="true">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} />
      <circle cx={pts[n - 1][0]} cy={pts[n - 1][1]} r={3.5} />
    </svg>
  );
}

/** Change against the previous period, with an arrow and a word so it never relies on color. */
export function Delta({ now, before, vs, upIsGood = true, points = false }: { now: number; before: number; vs: string; upIsGood?: boolean; points?: boolean }) {
  if (!before && !now) return <span className="delta" data-tone="flat">No change {vs}</span>;
  const change = points ? (now - before) * 100 : before ? ((now - before) / before) * 100 : null;
  if (change === null) return <span className="delta" data-tone={upIsGood ? "good" : "bad"}>New {vs}</span>;
  const r = Math.round(change);
  const tone = r === 0 ? "flat" : (r > 0) === upIsGood ? "good" : "bad";
  return <span className="delta" data-tone={tone}><b aria-hidden="true">{r > 0 ? "▲" : r < 0 ? "▼" : "•"}</b>{r > 0 ? "+" : ""}{r}{points ? " pts" : "%"} {vs}</span>;
}

/** Label, headline value, optional change and trend. */
export function StatTile({ label, value, children, trend }: { label: string; value: ReactNode; children?: ReactNode; trend?: number[] }) {
  return (
    <div className="kpi">
      <span className="kpilabel">{label}</span>
      <div className="kpirow"><span className="big">{value}</span>{trend && <Sparkline values={trend} />}</div>
      {children && <div className="note">{children}</div>}
    </div>
  );
}

/** One whole split into parts (8px, no text inside), with a legend that names and counts every part. */
export function SegmentBar({ parts, name }: { parts: Array<{ label: string; value: number; tone: string }>; name: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <div className="segwrap">
      <div className="seg" role="img" aria-label={`${name}: ${parts.map((p) => `${p.value} ${p.label}`).join(", ")}`}>
        {parts.filter((p) => p.value > 0).map((p) => <i key={p.label} data-tone={p.tone} style={{ flexGrow: total ? p.value : 0 }} />)}
      </div>
      <ul className="legend">
        {parts.map((p) => <li key={p.label}><i data-tone={p.tone} aria-hidden="true" />{p.label}<strong>{fmt(p.value)}</strong></li>)}
      </ul>
    </div>
  );
}
