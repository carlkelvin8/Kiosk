import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth } from "../api/context";
import { creditLevel, type BranchCredit } from "../api/types";
import { creditsChanged, useCredits } from "./Shell";
import { Empty, ErrorNote, useAction } from "./ui";

const STATUS = { ok: "OK", low: "Running low", out: "Used up: AI paused" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function CreditBar({ b }: { b: BranchCredit }) {
  const level = creditLevel(b.used, b.allowance);
  const pct = b.allowance > 0 ? Math.min(100, Math.round((b.used / b.allowance) * 100)) : 0;
  return <div className="allowbar" data-level={level} role="progressbar" aria-label={`${b.branch} AI images used`} aria-valuemin={0} aria-valuemax={b.allowance} aria-valuenow={b.used}><i style={{ width: `${pct}%` }} /></div>;
}

/** Each branch's AI credits this month. Admins can ask the developer for a reload; the developer approves on the Developer page. */
export function BranchCredits() {
  const { api, canEdit, isDev } = useAuth();
  const c = useCredits();
  const { run, busy } = useAction();
  const [amount, setAmount] = useState<Record<string, number>>({});
  const ask = (b: BranchCredit) => { const n = amount[b.branch] ?? 100; void run(async () => { await api.requestReload(b.branch, n); creditsChanged(); }, `Reload requested for ${b.branch}. The developer has been notified.`); };
  const lim = c.data?.[0]?.monthlyLimit;
  return (
    <section className="card" aria-labelledby="allow-h" id="reload">
      <div><h2 id="allow-h">AI credits this month</h2><p className="sub">{lim ? `Each branch can make ${lim.toLocaleString("en")} AI images a month.` : "AI images each branch can make this month."} At 100% that branch's kiosks stop AI previews until the developer reloads it.</p></div>
      <ErrorNote message={c.error} retry={c.reload} />
      {c.data && c.data.length === 0 && <Empty>No branches yet. Add a kiosk with a site (branch) name.</Empty>}
      {c.data && c.data.length > 0 && (
        <div className="tablewrap"><table className="table credits"><thead><tr><th>Branch</th><th>Used this month</th><th>Left</th><th>Status</th>{canEdit && !isDev && <th>Reload</th>}</tr></thead>
          <tbody>{c.data.map((b) => {
            const level = creditLevel(b.used, b.allowance);
            return (
              <tr key={b.branch} data-level={level}>
                <td><strong>{b.branch}</strong><small className="muted block">{b.kiosks} {b.kiosks === 1 ? "kiosk" : "kiosks"}{b.reloaded ? ` · +${b.reloaded.toLocaleString("en")} reloaded` : ""}</small></td>
                <td className="credituse"><CreditBar b={b} /><span>{b.used.toLocaleString("en")} of {b.allowance.toLocaleString("en")}</span></td>
                <td>{Math.max(0, b.allowance - b.used).toLocaleString("en")}</td>
                <td><span className={`creditstatus ${level}`}>{STATUS[level]}</span>{b.request && <small className="muted block">Reload of {b.request.images.toLocaleString("en")} requested {when(b.request.at)}</small>}</td>
                {canEdit && !isDev && <td>{b.request ? <span className="muted">Waiting for developer</span> : (
                  <div className="btnrow">
                    <select aria-label={`Images to request for ${b.branch}`} value={amount[b.branch] ?? 100} onChange={(e) => setAmount({ ...amount, [b.branch]: Number(e.target.value) })}>
                      {[100, 200, 500, 1000].map((n) => <option key={n} value={n}>{n} images</option>)}
                    </select>
                    <Button auto variant={level === "ok" ? "secondary" : "primary"} disabled={busy} onClick={() => ask(b)}>Request reload</Button>
                  </div>
                )}</td>}
              </tr>
            );
          })}</tbody></table></div>
      )}
    </section>
  );
}
