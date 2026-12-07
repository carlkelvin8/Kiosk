import { useState, type FormEvent } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { daysAgo, downloadCsv, previewSummary, toCsv } from "../api/insights";
import { summarizeUsage } from "../api/types";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, Field, Modal, useAction } from "../components/ui";

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;
const NOTE = { none: "No budget recorded yet.", ok: "Enough budget for now.", low: "Running low. Reload your OpenAI credits soon.", empty: "Budget used up. Reload your OpenAI credits." } as const;

export function Usage() {
  const { api, canEdit } = useAuth();
  const u = useLoad(() => api.usage(), [api], 30_000);
  const { run, busy } = useAction();
  const [amount, setAmount] = useState("");
  const [price, setPrice] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; amountUsd: number } | null>(null);
  const days = usePaged(u.data?.days ?? []);
  const [period, setPeriod] = useState(7);
  const stats = useLoad(() => api.previewStats(daysAgo(period - 1)), [api, period], 30_000);
  const results = previewSummary(stats.data ?? []);
  const kioskPage = usePaged(results.kiosks);
  const exportDays = () => downloadCsv("ai-usage.csv", toCsv(["Day", "Images", `${costLabel} USD`], (u.data?.days ?? []).map((d) => [d.day, d.images, Number(d.costUsd.toFixed(4))])));
  const actual = u.data?.source === "openai";
  const kind = actual ? "actual" : "estimate";
  const costLabel = actual ? "Cost" : "Estimated cost";
  const s = u.data ? summarizeUsage(u.data, new Date().toISOString().slice(0, 10)) : null;
  const left = s && s.loaded ? Math.min(100, Math.max(0, (s.remaining / s.loaded) * 100)) : 0;
  const amountOk = Number(amount) > 0 && Number(amount) <= 10_000;
  const priceValue = price ?? String(u.data?.costPerImageUsd ?? "");
  const priceOk = Number(priceValue) > 0 && Number(priceValue) <= 10;

  const addReload = (e: FormEvent) => { e.preventDefault(); if (!amountOk) return; void run(async () => { await api.addReload(Number(amount)); setAmount(""); await u.reload(); }, "Reload recorded"); };
  const savePrice = (e: FormEvent) => { e.preventDefault(); if (!priceOk) return; void run(async () => { await api.setCostPerImage(Number(priceValue)); setPrice(null); await u.reload(); }, "Price saved"); };

  return (
    <>
      <TopBar title="Usage" subtitle={actual ? "Spend is read from OpenAI and can lag by a few minutes. Credit left is your recorded reloads minus that spend." : "AI image generations and the estimated credit left. The exact balance is in your OpenAI billing page."} />
      <ErrorNote message={u.error} retry={u.reload} />
      {u.data?.source === "error" && <p className="errnote" role="alert">Couldn't read costs from OpenAI, so these are estimates. Check the OPENAI_ADMIN_KEY secret in Supabase.</p>}
      {u.data?.source === "estimate" && canEdit && <p className="sub">These are estimates. To show actual spend, add the OPENAI_ADMIN_KEY secret in Supabase.</p>}
      {s && (
        <>
          <div className="kpis">
            <div className="kpi"><span className="muted">Credit left ({kind})</span><span className="big">{s.loaded ? money(s.remaining) : "–"}</span><span className="muted note">{s.loaded ? `of ${money(s.loaded)} · about ${s.imagesLeft} images` : "Record a reload to start"}</span></div>
            <div className="kpi"><span className="muted">Spent ({kind})</span><span className="big">{money(s.spent)}</span><span className="muted note">{s.since ? `Since ${s.since}` : "Not tracking yet"}</span></div>
            <div className="kpi"><span className="muted">Images today</span><span className="big">{s.imagesToday}</span><span className="muted note">{s.imagesMonth} this month</span></div>
            <div className="kpi"><span className="muted">Images generated</span><span className="big">{s.imagesTotal}</span><span className="muted note">All recorded days</span></div>
          </div>
          <section className="card" aria-label="Budget status">
            <p className={s.level === "low" || s.level === "empty" ? "errnote" : "sub"} role="status">{NOTE[s.level]}</p>
            <div className="track" role="meter" aria-label="Credit left" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(left)}><div className="fill" data-level={s.level} style={{ width: `${left}%` }} /></div>
          </section>
        </>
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
            <div className="tablewrap"><table className="table"><thead><tr><th>Kiosk</th><th>Succeeded</th><th>Failed</th><th>Estimated cost</th></tr></thead>
              <tbody>{kioskPage.rows.map((k) => <tr key={k.id}><td><strong>{k.name}</strong></td><td>{k.ok}</td><td>{k.failed}</td><td className="muted">{money(k.ok * (u.data?.costPerImageUsd ?? 0))}</td></tr>)}</tbody></table></div>
            <Pager {...kioskPage} noun="kiosks" />
          </>
        )}
      </section>
      {u.data && canEdit && (
        <section className="card settings" aria-labelledby="budget-h">
          <h2 id="budget-h">Budget</h2>
          <div className="setrow">
            <div className="setinfo"><h3>Record a reload</h3><p className="sub">After you buy credits in OpenAI, enter the amount here. This does not charge anything.</p></div>
            <form onSubmit={addReload} noValidate className="formgrid">
              <Field label="Amount (USD)"><input inputMode="decimal" placeholder="5.00" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
              <div className="btnrow end"><Button auto type="submit" disabled={busy || !amountOk}>Add reload</Button></div>
            </form>
          </div>
          <div className="setrow">
            <div className="setinfo"><h3>Price per image</h3><p className="sub">Used for the estimate. Compare with your OpenAI usage page and adjust. Changes apply to new images only.</p></div>
            <form onSubmit={savePrice} noValidate className="formgrid">
              <Field label="USD per image"><input inputMode="decimal" value={priceValue} onChange={(e) => setPrice(e.target.value)} /></Field>
              <div className="btnrow end"><Button auto type="submit" disabled={busy || !priceOk || price === null}>Save price</Button></div>
            </form>
          </div>
          {u.data.reloads.length > 0 && (
            <div className="tablewrap"><table className="table"><thead><tr><th>Reload date</th><th>Amount</th><th><span className="sr">Action</span></th></tr></thead>
              <tbody>{u.data.reloads.map((r) => (
                <tr key={r.id}><td>{new Date(r.at).toLocaleString()}</td><td><strong>{money(r.amountUsd)}</strong></td>
                  <td><Button variant="secondary" auto className="danger" aria-label={`Remove reload of ${money(r.amountUsd)}`} onClick={() => setUndo(r)}>Remove</Button></td></tr>
              ))}</tbody></table></div>
          )}
        </section>
      )}
      {u.data && (
        <section className="card" aria-labelledby="daily-h">
          <div className="cardhead"><h2 id="daily-h">Daily generations</h2><Button variant="secondary" auto disabled={!u.data.days.length} onClick={exportDays}>Export CSV</Button></div>
          {u.data.days.length === 0 ? <Empty>No images generated yet.</Empty> : (
            <div className="tablewrap"><table className="table"><thead><tr><th>Day</th><th>Images</th><th>{costLabel}</th></tr></thead>
              <tbody>{days.rows.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.images}</td><td className="muted">{money(d.costUsd)}</td></tr>)}</tbody></table></div>
          )}
          <Pager {...days} noun="days" />
        </section>
      )}
      {undo && (
        <Modal title="Remove this reload?" onClose={() => setUndo(null)}>
          <p>The {money(undo.amountUsd)} entry is removed from the budget. Your OpenAI account is not affected.</p>
          <div className="btnrow"><Button variant="secondary" auto onClick={() => setUndo(null)}>Cancel</Button>
            <Button auto className="danger-solid" onClick={async () => { await run(() => api.deleteReload(undo.id), "Reload removed"); setUndo(null); void u.reload(); }}>Remove reload</Button></div>
        </Modal>
      )}
    </>
  );
}
