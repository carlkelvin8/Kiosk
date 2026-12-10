import type { Category } from "./types";
import { HAIR_COLORS } from "../../../kiosk/src/colors";
import type { PreviewStat, SessionRow } from "./types";

/** Salon name of a swatch ("Rose Brown", "Natural 3-0"); the hex itself when it is not in the dye chart. */
export function colorName(hex: string): string {
  const c = HAIR_COLORS.find((x) => x.hex.toLowerCase() === hex.toLowerCase());
  if (!c) return hex;
  return c.code ? `${c.group.charAt(0).toUpperCase()}${c.group.slice(1).replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`)} ${c.code}` : c.name;
}

export function popularColors(rows: SessionRow[], n = 8) {
  const count = new Map<string, number>();
  for (const r of rows) if (r.colorHex) count.set(r.colorHex.toUpperCase(), (count.get(r.colorHex.toUpperCase()) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([hex, uses]) => ({ hex, name: colorName(hex), uses }));
}

export function funnel(rows: SessionRow[]) {
  return [
    ["Sessions started", rows.length],
    ["Chose a style", rows.filter((r) => r.styleName).length],
    ["Printed or sent to phone", rows.filter((r) => r.printed || r.sentToPhone).length],
  ] as Array<[string, number]>;
}

/** Session counts per local hour of day (0-23) and per weekday (Sunday first). */
export function busyTimes(rows: SessionRow[]) {
  const hours = Array<number>(24).fill(0), days = Array<number>(7).fill(0);
  for (const r of rows) { const d = new Date(r.startedAt); hours[d.getHours()]++; days[d.getDay()]++; }
  return { hours, days };
}

/** Sessions per weekday (Monday first) and local hour: rows[day][hour]. */
export function weekHours(rows: SessionRow[]) {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const r of rows) { const d = new Date(r.startedAt); grid[(d.getDay() + 6) % 7][d.getHours()]++; }
  return grid;
}

/** Who the chosen styles were for: men's, women's or unisex styles. Unknown styles are left out. */
export function audienceSplit(rows: Array<{ styleName: string | null }>, styles: Array<{ name: string; category: Category }>) {
  const category = new Map(styles.map((s) => [s.name, s.category]));
  const out = { MEN: 0, WOMEN: 0, UNISEX: 0 };
  for (const { styleName } of rows) { const c = styleName ? category.get(styleName) : undefined; if (c) out[c]++; }
  return out;
}

/** How customers kept their picture: printed only, phone only, both, or not kept. */
export function takeaway(rows: SessionRow[]) {
  const out = { print: 0, phone: 0, both: 0, none: 0 };
  for (const r of rows) out[r.printed && r.sentToPhone ? "both" : r.printed ? "print" : r.sentToPhone ? "phone" : "none"]++;
  return out;
}

export const OUTCOME_LABEL: Record<string, string> = {
  ok: "Success", provider_timeout: "AI took too long", provider_failed: "AI service error", provider_busy: "AI service busy",
  provider_auth: "API key rejected", provider_no_credit: "Out of AI credits", no_image: "Photo refused or no face found",
  daily_limit: "Kiosk hit its daily limit", monthly_limit: "Monthly AI images used up", server_error: "Server error",
};

export function previewSummary(stats: PreviewStat[]) {
  const outcomes = new Map<string, number>(), kiosks = new Map<string, { name: string; ok: number; failed: number }>();
  let ok = 0, failed = 0;
  for (const s of stats) {
    const good = s.outcome === "ok";
    if (good) ok += s.n; else { failed += s.n; outcomes.set(s.outcome, (outcomes.get(s.outcome) ?? 0) + s.n); }
    const k = kiosks.get(s.kioskId) ?? { name: s.kioskName, ok: 0, failed: 0 };
    if (good) k.ok += s.n; else k.failed += s.n;
    kiosks.set(s.kioskId, k);
  }
  return {
    ok, failed,
    reasons: [...outcomes].sort((a, b) => b[1] - a[1]).map(([code, n]) => ({ code, label: OUTCOME_LABEL[code] ?? code, n })),
    kiosks: [...kiosks].map(([id, k]) => ({ id, ...k })).sort((a, b) => b.ok + b.failed - (a.ok + a.failed)),
  };
}

/** CSV with quoting, and a leading apostrophe on cells a spreadsheet would run as a formula. */
export function toCsv(header: string[], rows: Array<Array<string | number | boolean | null>>): string {
  const cell = (v: string | number | boolean | null) => {
    let s = v === null ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function downloadCsv(name: string, csv: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}

/** The salons are in the Philippines, so days are counted there, as the database does. */
const PH_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" });
/** Philippine calendar day, YYYY-MM-DD. */
export const dayOf = (d: Date) => PH_DAY.format(d);
export const daysAgo = (n: number) => dayOf(new Date(Date.now() - n * 86_400_000));

/** Most chosen styles for one audience. Unisex styles count under both men and women, as on the kiosk. */
export function popularStyles(rows: Array<{ styleName: string | null }>, styles: Array<{ name: string; category: Category }>, audience: "all" | "MEN" | "WOMEN", n = 8) {
  const category = new Map(styles.map((s) => [s.name, s.category]));
  const uses = new Map<string, number>();
  for (const { styleName } of rows) {
    if (!styleName) continue;
    const c = category.get(styleName);
    if (audience !== "all" && c !== audience && c !== "UNISEX") continue;
    uses.set(styleName, (uses.get(styleName) ?? 0) + 1);
  }
  return [...uses].map(([name, count]) => ({ name, uses: count })).sort((x, y) => y.uses - x.uses || x.name.localeCompare(y.name)).slice(0, n);
}

/** One entry per local day from `days - 1` days ago to today, with what happened that day. */
export function daily(rows: SessionRow[], days: number) {
  const out = Array.from({ length: days }, (_, i) => ({ day: daysAgo(days - 1 - i), sessions: 0, prints: 0, converted: 0 }));
  const at = new Map(out.map((d, i) => [d.day, i]));
  for (const r of rows) {
    const i = at.get(dayOf(new Date(r.startedAt)));
    if (i === undefined) continue;
    out[i].sessions++;
    if (r.printed) out[i].prints++;
    if (r.printed || r.sentToPhone) out[i].converted++;
  }
  return out;
}

/** Totals for a set of sessions: count, prints, share that printed or sent to phone, average length. */
export function periodStats(rows: SessionRow[]) {
  const timed = rows.filter((r) => r.durationS != null);
  return {
    sessions: rows.length,
    prints: rows.filter((r) => r.printed).length,
    conversion: rows.length ? rows.filter((r) => r.printed || r.sentToPhone).length / rows.length : 0,
    avgS: timed.length ? Math.round(timed.reduce((a, r) => a + (r.durationS ?? 0), 0) / timed.length) : 0,
  };
}

/** Short and long labels for a YYYY-MM-DD day, in local time. */
export function dayLabels(day: string, days: number) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return {
    label: days <= 7 ? date.toLocaleDateString("en", { weekday: "short" }) : date.toLocaleDateString("en", { month: "short", day: "numeric" }),
    full: date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }),
  };
}
