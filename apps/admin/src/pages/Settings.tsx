import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { validateSettings, type Role, type Settings as S } from "../api/types";
import { CREDITS_CHANGED, TopBar } from "../components/Shell";
import { ErrorNote, Field, Modal, useAction } from "../components/ui";

const SECTIONS = [["set-kiosk", "Kiosk sessions"], ["set-privacy", "Privacy"], ["set-look", "Welcome screen"], ["pw-h", "My password"], ["users-h", "Dashboard users"], ["sample-h", "Sample data"]] as const;

/** Quick picks under a number field: one tap sets a common value. */
function Presets({ values, unit, current, disabled, onPick }: { values: number[]; unit: string; current: number; disabled: boolean; onPick: (n: number) => void }) {
  return (
    <div className="presets" role="group" aria-label="Quick picks">
      {values.map((n) => <button key={n} type="button" className="preset" aria-pressed={current === n} disabled={disabled} onClick={() => onPick(n)}>{n} {unit}</button>)}
    </div>
  );
}

function SetCard({ id, icon, title, sub, children }: { id: string; icon: ReactNode; title: string; sub: string; children: ReactNode }) {
  return (
    <section className="card setcard" aria-labelledby={id}>
      <div className="sethead">
        <span className="setico" aria-hidden="true">{icon}</span>
        <div><h2 id={id}>{title}</h2><p className="sub">{sub}</p></div>
      </div>
      {children}
    </section>
  );
}

const I = {
  clock: <svg className="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  shield: <svg className="ico" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>,
  screen: <svg className="ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></svg>,
  key: <svg className="ico" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3" /></svg>,
  users: <svg className="ico" viewBox="0 0 24 24"><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 010 8M22 21c0-3-1.5-5-4-5.6" /></svg>,
  trash: <svg className="ico" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>,
};

export function Settings() {
  const { api, canEdit, isDev, me } = useAuth();
  const cfg = useLoad(() => api.settings(), [api]);
  const stats = useLoad(() => api.overview(), [api]);
  const { run, busy } = useAction();
  const [draft, setDraft] = useState<S | null>(null);
  const [confirmSample, setConfirmSample] = useState(false);
  const v = draft ?? cfg.data;
  const err = v ? validateSettings(v) : null;
  const set = (p: Partial<S>) => v && setDraft({ ...v, ...p });
  const num = (s: string) => (s === "" ? NaN : Number(s));
  const showVal = (n: number) => (Number.isNaN(n) ? "" : n);
  const sample = canEdit && stats.data?.isSample;
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const save = (e: FormEvent) => { e.preventDefault(); if (v && !err) void run(async () => { await api.saveSettings(v); setDraft(null); await cfg.reload(); window.dispatchEvent(new Event(CREDITS_CHANGED)); }, "Settings saved"); };
  return (
    <>
      <TopBar title="Settings" subtitle="Kiosk behavior, privacy retention and who can sign in." />
      <ErrorNote message={cfg.error} retry={cfg.reload} />
      {cfg.data && (
        <div className="kpis setglance" aria-label="Current kiosk settings">
          <Glance label="Kiosk resets after" value={`${cfg.data.idleTimeoutS}s`} note="without a touch" />
          <Glance label="AI previews per kiosk" value={cfg.data.previewDailyCap.toLocaleString("en")} note="each day, at most" />
          <Glance label="AI images per month" value={cfg.data.aiMonthlyLimit.toLocaleString("en")} note="stops at 100% until reload" />
          <Glance label="Phone links last" value={`${cfg.data.photoRetentionMin} min`} note="then the image is deleted" />
          <Glance label="Welcome screen" value={cfg.data.defaultLanguage === "fil" ? "Filipino" : "English"} note={`${cfg.data.defaultTheme === "dark" ? "Dark" : "Light"} theme`} />
        </div>
      )}
      <div className="setlayout">
        <nav className="setnav" aria-label="Settings sections">
          {SECTIONS.filter(([id]) => (id === "users-h" ? canEdit : id === "sample-h" ? sample : true)).map(([id, label]) => (
            <button key={id} type="button" onClick={() => jump(id)}>{label}</button>
          ))}
        </nav>
        <div className="setmain">
          {v && (
            <form onSubmit={save} noValidate className="setform">
              <SetCard id="set-kiosk" icon={I.clock} title="Kiosk sessions" sub="When a kiosk resets itself, and how many paid previews it may make.">
                <div className="formgrid">
                  <Field label="Idle timeout (seconds)" unit="sec" hint="After this long without a touch, the photo is wiped and the kiosk returns to Welcome. 15 to 600."
                    extra={<Presets values={[30, 60, 120]} unit="s" current={v.idleTimeoutS} disabled={!canEdit} onPick={(n) => set({ idleTimeoutS: n })} />}>
                    <input inputMode="numeric" disabled={!canEdit} value={showVal(v.idleTimeoutS)} onChange={(e) => set({ idleTimeoutS: num(e.target.value) })} />
                  </Field>
                  <Field label="AI previews per kiosk per day" unit="/ day" hint="Each preview is a paid AI call. When a kiosk reaches this number it stops making previews until tomorrow. 10 to 5000."
                    extra={<Presets values={[100, 300, 500]} unit="" current={v.previewDailyCap} disabled={!canEdit} onPick={(n) => set({ previewDailyCap: n })} />}>
                    <input inputMode="numeric" disabled={!canEdit} value={showVal(v.previewDailyCap)} onChange={(e) => set({ previewDailyCap: num(e.target.value) })} />
                  </Field>
                  <Field label="AI images per branch per month" unit="/ month" hint={isDev ? "How many AI images each branch may make each month. The dashboard warns at 80%. At 100% that branch stops AI previews until you approve a reload. 10 to 1,000,000." : "Set by the developer. Each branch may make this many AI images a month; ask for a reload on the Usage page."}
                    extra={<Presets values={[100, 500, 1000]} unit="" current={v.aiMonthlyLimit} disabled={!isDev} onPick={(n) => set({ aiMonthlyLimit: n })} />}>
                    <input inputMode="numeric" disabled={!isDev} value={showVal(v.aiMonthlyLimit)} onChange={(e) => set({ aiMonthlyLimit: num(e.target.value) })} />
                  </Field>
                </div>
              </SetCard>
              <SetCard id="set-privacy" icon={I.shield} title="Privacy" sub="How long a customer's shared picture stays available.">
                <div className="formgrid">
                  <Field label="Phone link lifetime (minutes)" unit="min" hint="How long a shared QR link keeps working before the image is deleted. 5 to 60."
                    extra={<Presets values={[5, 15, 30]} unit="min" current={v.photoRetentionMin} disabled={!canEdit} onPick={(n) => set({ photoRetentionMin: n })} />}>
                    <input inputMode="numeric" disabled={!canEdit} value={showVal(v.photoRetentionMin)} onChange={(e) => set({ photoRetentionMin: num(e.target.value) })} />
                  </Field>
                  <ul className="assure">
                    <li>The customer's photo is wiped when the session ends or times out.</li>
                    <li>Insights only keep counts: style, color and time. No faces, no names.</li>
                  </ul>
                </div>
              </SetCard>
              <SetCard id="set-look" icon={I.screen} title="Welcome screen" sub="What a customer sees first on the kiosk.">
                <div className="formgrid">
                  <fieldset className="choices" disabled={!canEdit}>
                    <legend>Default language</legend>
                    {([["en", "English", "Hello! Let's find your look."], ["fil", "Filipino", "Kumusta! Hanapin natin ang bagay sa'yo."]] as const).map(([k, label, eg]) => (
                      <label key={k} className="choice"><input type="radio" name="lang" checked={v.defaultLanguage === k} onChange={() => set({ defaultLanguage: k })} /><span><strong>{label}</strong><small>{eg}</small></span></label>
                    ))}
                  </fieldset>
                  <fieldset className="choices" disabled={!canEdit}>
                    <legend>Default theme</legend>
                    {([["dark", "Dark"], ["light", "Light"]] as const).map(([k, label]) => (
                      <label key={k} className="choice"><input type="radio" name="theme" checked={v.defaultTheme === k} onChange={() => set({ defaultTheme: k })} />
                        <span className="themeprev" data-theme-preview={k} aria-hidden="true"><i /><i /><i /></span><span><strong>{label}</strong></span></label>
                    ))}
                  </fieldset>
                </div>
              </SetCard>
              {err && <p className="errnote" role="alert">{err}</p>}
              {canEdit ? (
                <div className="savebar" data-dirty={!!draft}>
                  <span className="sub">{draft ? "You have unsaved changes." : "All changes saved."}</span>
                  {draft && <Button variant="secondary" auto type="button" onClick={() => setDraft(null)}>Discard</Button>}
                  <Button auto type="submit" disabled={busy || !!err || !draft}>Save settings</Button>
                </div>
              ) : <p className="sub">Only admins can change settings.</p>}
            </form>
          )}
          <MyPassword />
          {canEdit && <AdminUsers meId={me!.id} />}
          {sample && (
            <SetCard id="sample-h" icon={I.trash} title="Sample data" sub="The dashboard is showing demo kiosks and sessions. Remove them when you are ready for real data.">
              <div><Button variant="secondary" auto className="danger" onClick={() => setConfirmSample(true)}>Remove sample data</Button></div>
            </SetCard>
          )}
        </div>
      </div>
      {confirmSample && (
        <Modal title="Remove sample data?" onClose={() => setConfirmSample(false)}>
          <p>This deletes the demo kiosks and their sessions. Kiosks you added yourself are not touched.</p>
          <div className="btnrow"><Button variant="secondary" auto onClick={() => setConfirmSample(false)}>Cancel</Button>
            <Button auto className="danger-solid" onClick={async () => { await run(() => api.clearSample(), "Sample data removed"); setConfirmSample(false); void stats.reload(); }}>Remove</Button></div>
        </Modal>
      )}
    </>
  );
}

function Glance({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="kpi"><span className="kpilabel">{label}</span><span className="big">{value}</span><span className="note muted">{note}</span></div>;
}

function MyPassword() {
  const { api } = useAuth(); const { run, busy } = useAction();
  const [next, setNext] = useState(""); const [again, setAgain] = useState("");
  const mismatch = again !== "" && next !== again;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => { await api.changePassword(next); return true; }, "Password changed");
    if (ok) { setNext(""); setAgain(""); }
  };
  const strength = next.length === 0 ? 0 : next.length < 12 ? 1 : next.length < 16 ? 2 : 3;
  return (
    <SetCard id="pw-h" icon={I.key} title="My password" sub="Use at least 12 characters. A short sentence is easy to remember and hard to guess.">
      <form onSubmit={submit} noValidate className="formgrid">
        <Field label="New password" hint="At least 12 characters."
          extra={<div className="meter" data-level={strength} aria-hidden="true"><i /><i /><i /><span>{["", "Too short", "Good", "Strong"][strength]}</span></div>}>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Repeat new password"><input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" /></Field>
        <div className="btnrow end"><Button auto type="submit" disabled={busy || next.length < 12 || next !== again}>Change password</Button></div>
      </form>
      {mismatch && <p className="errnote" role="alert">The two passwords do not match.</p>}
    </SetCard>
  );
}

function AdminUsers({ meId }: { meId: string }) {
  const { api, isDev } = useAuth(); const { run, busy } = useAction();
  const users = useLoad(() => api.admins(), [api]);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [role, setRole] = useState<Role>("viewer");
  const [remove, setRemove] = useState<{ id: string; email: string } | null>(null);
  const add = async (e: FormEvent) => { e.preventDefault(); const ok = await run(async () => { await api.createAdmin(email, password, role); return true; }, "User created"); if (ok) { setEmail(""); setPassword(""); await users.reload(); } };
  const list = users.data ?? [];
  return (
    <SetCard id="users-h" icon={I.users} title="Dashboard users" sub={`${list.length} ${list.length === 1 ? "person" : "people"} can sign in. Admins change things; staff can only look.`}>
      <ErrorNote message={users.error} retry={users.reload} />
      <div className="tablewrap"><table className="table"><thead><tr><th>User</th><th>Role</th><th><span className="sr">Actions</span></th></tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id}><td><span className="userrow"><span className="avatar sm" aria-hidden="true">{u.email.slice(0, 2).toUpperCase()}</span><span>{u.email}{u.id === meId && <small>You</small>}</span></span></td>
            <td><select aria-label={`Role for ${u.email}`} value={u.role} disabled={u.id === meId} onChange={(e) => run(async () => { await api.setAdminRole(u.id, e.target.value as Role); await users.reload(); }, "Role updated")}><option value="admin">Admin</option><option value="viewer">Staff</option>{(isDev || u.role === "developer") && <option value="developer">Developer</option>}</select></td>
            <td>{u.id !== meId && <Button variant="secondary" auto className="danger" aria-label={`Remove ${u.email}`} onClick={() => setRemove(u)}>Remove</Button>}</td></tr>
        ))}</tbody></table></div>
      <div className="addbox">
        <h3 className="addhead">Add a user</h3>
        <form onSubmit={add} noValidate className="formgrid">
          <Field label="Email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
          <Field label="Temporary password" hint="At least 12 characters. Share it privately."><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Role" hint="Staff can look but not change anything."><select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="viewer">Staff</option><option value="admin">Admin</option></select></Field>
          <div className="btnrow end"><Button auto type="submit" disabled={busy || !email || password.length < 12}>Add user</Button></div>
        </form>
      </div>
      {remove && (
        <Modal title="Remove this user?" onClose={() => setRemove(null)}>
          <p>{remove.email} will no longer be able to sign in.</p>
          <div className="btnrow"><Button variant="secondary" auto onClick={() => setRemove(null)}>Cancel</Button>
            <Button auto className="danger-solid" onClick={async () => { await run(() => api.deleteAdmin(remove.id), "User removed"); setRemove(null); void users.reload(); }}>Remove user</Button></div>
        </Modal>
      )}
    </SetCard>
  );
}
