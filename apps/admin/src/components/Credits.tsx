import { useState } from "react";
import { Button } from "@hairapp/ui";
import { useAuth } from "../api/context";
import { creditLevel, validateReloadPayment, type BranchCredit, type ReloadPayment } from "../api/types";
import { creditsChanged, useCredits } from "./Shell";
import { Empty, ErrorNote, Field, Modal, useAction } from "./ui";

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
  const [paying, setPaying] = useState<BranchCredit | null>(null);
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
                    <Button auto variant={level === "ok" ? "secondary" : "primary"} disabled={busy} onClick={() => setPaying(b)}>Request reload</Button>
                  </div>
                )}</td>}
              </tr>
            );
          })}</tbody></table></div>
      )}
      {paying && <PayModal branch={paying.branch} images={amount[paying.branch] ?? 100} busy={busy} onClose={() => setPaying(null)}
        onSend={(pay) => void run(async () => { await api.requestReload(paying.branch, amount[paying.branch] ?? 100, pay); setPaying(null); creditsChanged(); }, `Reload requested for ${paying.branch}. The developer has been notified.`)} />}
    </section>
  );
}

const EMPTY_PAY = { reference: "", amount: "", billName: "", billTin: "", billAddress: "", billEmail: "" };

/** Step 1: pay with the GCash QR. Step 2: the GCash reference number and who the invoice is for. */
function PayModal({ branch, images, busy, onClose, onSend }: { branch: string; images: number; busy: boolean; onClose: () => void; onSend: (p: ReloadPayment) => void }) {
  const [f, setF] = useState(EMPTY_PAY);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY_PAY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const send = () => {
    const pay: ReloadPayment = { ...f, amount: Number(f.amount.replace(/[,₱\s]/g, "")) };
    const e = validateReloadPayment(pay); setErr(e); if (!e) onSend(pay);
  };
  return (
    <Modal title={`Reload ${images.toLocaleString("en")} AI images for ${branch}`} onClose={onClose}>
      <div className="paygrid">
        <div className="payqr">
          <p className="paystep"><b>1</b> Pay with GCash</p>
          <img src="/brand/gcash-qr.webp" alt="GCash QR code for the reload payment" width={240} />
          <small className="muted">Scan with GCash or any InstaPay bank app. Transfer fees may apply. Keep the receipt.</small>
        </div>
        <form className="payform" onSubmit={(e) => { e.preventDefault(); send(); }} noValidate>
          <p className="paystep"><b>2</b> Payment and invoice details</p>
          <Field label="GCash reference number" hint="On the GCash receipt, e.g. 1234 567 890123."><input inputMode="numeric" autoComplete="off" value={f.reference} onChange={set("reference")} /></Field>
          <Field label="Amount paid" unit="PHP"><input inputMode="decimal" value={f.amount} onChange={set("amount")} /></Field>
          <Field label="Bill to (name or company)"><input autoComplete="organization" value={f.billName} onChange={set("billName")} /></Field>
          <Field label="TIN (optional)"><input inputMode="numeric" value={f.billTin} onChange={set("billTin")} /></Field>
          <Field label="Billing address"><textarea rows={2} autoComplete="street-address" value={f.billAddress} onChange={set("billAddress")} /></Field>
          <Field label="Send the invoice to (email)"><input type="email" autoComplete="email" value={f.billEmail} onChange={set("billEmail")} /></Field>
          {err && <p className="formerr" role="alert">{err}</p>}
          <div className="btnrow end-right"><Button auto variant="secondary" type="button" onClick={onClose}>Cancel</Button><Button auto type="submit" disabled={busy}>Send reload request</Button></div>
        </form>
      </div>
    </Modal>
  );
}
