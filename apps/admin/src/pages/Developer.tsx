import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { creditLevel, type ReloadRequest } from "../api/types";
import { CreditBar } from "../components/Credits";
import { Pager, usePaged } from "../components/Pager";
import { TopBar, creditsChanged, useCredits } from "../components/Shell";
import { Empty, ErrorNote, useAction } from "../components/ui";

const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const STATUS = { ok: "OK", low: "Running low", out: "Used up" } as const;
const peso = (n: number) => `PHP ${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function Pay({ r }: { r: ReloadRequest }) {
  if (!r.pay) return <span className="muted">No payment details</span>;
  return <><strong>{peso(r.pay.amount)}</strong><small className="muted block">GCash ref {r.pay.reference}</small></>;
}
function Bill({ r }: { r: ReloadRequest }) {
  if (!r.pay) return <span className="muted">–</span>;
  return <><strong>{r.pay.billName}</strong><small className="muted block">{r.pay.billTin ? `TIN ${r.pay.billTin} · ` : ""}{r.pay.billEmail}</small><small className="muted block">{r.pay.billAddress}</small></>;
}

/** Developer only: reload requests from the client, and every branch's AI credits. Approving adds the images to that branch at once. */
export function Developer() {
  const { api } = useAuth();
  const c = useCredits();
  const reqs = useLoad(() => api.reloadRequests(), [api], 60_000);
  const { run, busy } = useAction();
  const [add, setAdd] = useState<Record<string, string>>({});
  const pending = (reqs.data ?? []).filter((r) => r.status === "pending");
  const history = usePaged((reqs.data ?? []).filter((r) => r.status !== "pending"));
  const refresh = async () => { await reqs.reload(); creditsChanged(); };
  const decide = (id: string, approve: boolean, branch: string, images: number) =>
    void run(async () => { await api.decideReload(id, approve); await refresh(); }, approve ? `Added ${images.toLocaleString("en")} AI images to ${branch}` : `Declined the request for ${branch}`);
  const topUp = (branch: string) => { const n = Number(add[branch] ?? "100"); void run(async () => { await api.addReload(branch, n); setAdd({ ...add, [branch]: "100" }); await refresh(); }, `Added ${n.toLocaleString("en")} AI images to ${branch}`); };
  const byBranch = new Map((c.data ?? []).map((b) => [b.branch, b]));

  return (
    <>
      <TopBar title="Developer" subtitle="Reload requests from the client and every branch's AI credits this month. Check each GCash reference number in GCash before you approve. Only developer accounts see this page." />
      <section className="card" aria-labelledby="req-h">
        <div className="cardhead"><h2 id="req-h">Reload requests</h2>{pending.length > 0 && <span className="chip">{pending.length} waiting</span>}</div>
        <ErrorNote message={reqs.error} retry={reqs.reload} />
        {reqs.data && pending.length === 0 && <Empty>No reload requests waiting.</Empty>}
        {pending.length > 0 && (
          <div className="tablewrap"><table className="table credits"><thead><tr><th>Branch</th><th>Asked for</th><th>Payment</th><th>Invoice to</th><th>Requested</th><th>Action</th></tr></thead>
            <tbody>{pending.map((r) => { const b = byBranch.get(r.branch); return (
              <tr key={r.id}>
                <td><strong>{r.branch}</strong></td>
                <td>{r.images.toLocaleString("en")} images{b && <small className="muted block">{b.used.toLocaleString("en")} of {b.allowance.toLocaleString("en")} used</small>}</td>
                <td><Pay r={r} /></td>
                <td><Bill r={r} /></td>
                <td>{when(r.at)}<small className="muted block">{r.by}</small></td>
                <td><div className="btnrow"><Button auto disabled={busy} onClick={() => decide(r.id, true, r.branch, r.images)}>Approve and reload</Button><Button auto variant="secondary" disabled={busy} onClick={() => decide(r.id, false, r.branch, r.images)}>Decline</Button></div></td>
              </tr>); })}</tbody></table></div>
        )}
      </section>

      <section className="card" aria-labelledby="br-h">
        <div><h2 id="br-h">Branches</h2><p className="sub">AI images each branch has used this month. Add images to a branch without waiting for a request.</p></div>
        <ErrorNote message={c.error} retry={c.reload} />
        {c.data && c.data.length === 0 && <Empty>No branches yet.</Empty>}
        {c.data && c.data.length > 0 && (
          <div className="tablewrap"><table className="table credits"><thead><tr><th>Branch</th><th>Used this month</th><th>Left</th><th>Status</th><th>Add images</th></tr></thead>
            <tbody>{c.data.map((b) => { const level = creditLevel(b.used, b.allowance); return (
              <tr key={b.branch}>
                <td><strong>{b.branch}</strong><small className="muted block">{b.kiosks} {b.kiosks === 1 ? "kiosk" : "kiosks"}{b.reloaded ? ` · +${b.reloaded.toLocaleString("en")} reloaded` : ""}</small></td>
                <td className="credituse"><CreditBar b={b} /><span>{b.used.toLocaleString("en")} of {b.allowance.toLocaleString("en")}</span></td>
                <td>{Math.max(0, b.allowance - b.used).toLocaleString("en")}</td>
                <td><span className={`creditstatus ${level}`}>{STATUS[level]}</span>{b.request && <small className="muted block">Request waiting</small>}</td>
                <td><div className="btnrow"><input className="numinput" inputMode="numeric" aria-label={`Images to add to ${b.branch}`} value={add[b.branch] ?? "100"} onChange={(e) => setAdd({ ...add, [b.branch]: e.target.value })} /><Button auto variant="secondary" disabled={busy} onClick={() => topUp(b.branch)}>Add</Button></div></td>
              </tr>); })}</tbody></table></div>
        )}
      </section>

      <section className="card" aria-labelledby="hist-h">
        <div><h2 id="hist-h">Past requests</h2></div>
        {history.rows.length === 0 ? <Empty>No decided requests yet.</Empty> : (
          <div className="tablewrap"><table className="table"><thead><tr><th>Branch</th><th>Images</th><th>Payment</th><th>Invoice to</th><th>Requested</th><th>Result</th></tr></thead>
            <tbody>{history.rows.map((r) => <tr key={r.id}><td><strong>{r.branch}</strong></td><td>{r.images.toLocaleString("en")}</td><td><Pay r={r} /></td><td><Bill r={r} /></td><td>{when(r.at)}<small className="muted block">{r.by}</small></td><td>{r.status === "approved" ? "Approved" : "Declined"}{r.decidedAt && <small className="muted block">{when(r.decidedAt)}</small>}</td></tr>)}</tbody></table></div>
        )}
        <Pager {...history} noun="requests" />
      </section>
    </>
  );
}
