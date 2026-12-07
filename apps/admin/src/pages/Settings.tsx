import { useState, type FormEvent } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { validateSettings, type Role, type Settings as S } from "../api/types";
import { TopBar } from "../components/Shell";
import { ErrorNote, Field, Modal, useAction } from "../components/ui";

export function Settings() {
  const { api, canEdit, me } = useAuth();
  const cfg = useLoad(() => api.settings(), [api]);
  const stats = useLoad(() => api.overview(), [api]);
  const { run, busy } = useAction();
  const [draft, setDraft] = useState<S | null>(null);
  const [confirmSample, setConfirmSample] = useState(false);
  const v = draft ?? cfg.data;
  const err = v ? validateSettings(v) : null;
  const set = (p: Partial<S>) => v && setDraft({ ...v, ...p });
  const num = (s: string) => (s === "" ? NaN : Number(s));

  const save = (e: FormEvent) => { e.preventDefault(); if (v && !err) void run(async () => { await api.saveSettings(v); setDraft(null); await cfg.reload(); }, "Settings saved"); };
  return (
    <>
      <TopBar title="Settings" subtitle="Kiosk behavior, privacy retention and who can sign in." />
      <ErrorNote message={cfg.error} retry={cfg.reload} />
      {v && (
        <section className="card settings" aria-labelledby="kiosk-set">
          <h2 id="kiosk-set">Kiosks</h2>
          <form onSubmit={save} noValidate>
            <div className="setrow" role="group" aria-labelledby="set-session">
              <div className="setinfo"><h3 id="set-session">Session and cost</h3><p className="sub">When a kiosk resets itself, and how many paid previews it may make.</p></div>
              <div className="formgrid">
                <Field label="Idle timeout (seconds)" hint="After this long without a touch, the photo is wiped and the kiosk returns to Welcome. 15 to 600."><input inputMode="numeric" disabled={!canEdit} value={Number.isNaN(v.idleTimeoutS) ? "" : v.idleTimeoutS} onChange={(e) => set({ idleTimeoutS: num(e.target.value) })} /></Field>
                <Field label="AI previews per kiosk per day" hint="Each preview is a paid AI call. When a kiosk reaches this number it stops making previews until tomorrow. 10 to 5000."><input inputMode="numeric" disabled={!canEdit} value={Number.isNaN(v.previewDailyCap) ? "" : v.previewDailyCap} onChange={(e) => set({ previewDailyCap: num(e.target.value) })} /></Field>
              </div>
            </div>
            <div className="setrow" role="group" aria-labelledby="set-privacy">
              <div className="setinfo"><h3 id="set-privacy">Privacy</h3><p className="sub">How long a customer's shared picture stays available.</p></div>
              <div className="formgrid">
                <Field label="Phone link lifetime (minutes)" hint="How long a shared QR link keeps working before the image is deleted. 5 to 60."><input inputMode="numeric" disabled={!canEdit} value={Number.isNaN(v.photoRetentionMin) ? "" : v.photoRetentionMin} onChange={(e) => set({ photoRetentionMin: num(e.target.value) })} /></Field>
              </div>
            </div>
            <div className="setrow" role="group" aria-labelledby="set-look">
              <div className="setinfo"><h3 id="set-look">Language and theme</h3><p className="sub">What a customer sees first on the Welcome screen.</p></div>
              <div className="formgrid">
                <Field label="Default language"><select disabled={!canEdit} value={v.defaultLanguage} onChange={(e) => set({ defaultLanguage: e.target.value as S["defaultLanguage"] })}><option value="en">English</option><option value="fil">Filipino</option></select></Field>
                <Field label="Default theme"><select disabled={!canEdit} value={v.defaultTheme} onChange={(e) => set({ defaultTheme: e.target.value as S["defaultTheme"] })}><option value="dark">Dark</option><option value="light">Light</option></select></Field>
              </div>
            </div>
            {err && <p className="errnote" role="alert">{err}</p>}
            {canEdit ? (
              <div className="savebar">
                <span className="sub">{draft ? "You have unsaved changes." : "All changes saved."}</span>
                {draft && <Button variant="secondary" auto type="button" onClick={() => setDraft(null)}>Discard</Button>}
                <Button auto type="submit" disabled={busy || !!err || !draft}>Save settings</Button>
              </div>
            ) : <p className="sub">Only admins can change settings.</p>}
          </form>
        </section>
      )}
      <MyPassword />
      {canEdit && <AdminUsers meId={me!.id} />}
      {canEdit && stats.data?.isSample && (
        <section className="card settings" aria-labelledby="sample-h">
          <h2 id="sample-h">Sample data</h2>
          <p className="sub">The dashboard is showing demo kiosks and sessions. Remove them when you are ready for real data.</p>
          <Button variant="secondary" auto className="danger" onClick={() => setConfirmSample(true)}>Remove sample data</Button>
        </section>
      )}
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

function MyPassword() {
  const { api } = useAuth(); const { run, busy } = useAction();
  const [next, setNext] = useState(""); const [again, setAgain] = useState("");
  const mismatch = again !== "" && next !== again;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => { await api.changePassword(next); return true; }, "Password changed");
    if (ok) { setNext(""); setAgain(""); }
  };
  return (
    <section className="card settings" aria-labelledby="pw-h">
      <h2 id="pw-h">My password</h2>
      <form onSubmit={submit} noValidate className="formgrid">
        <Field label="New password" hint="At least 12 characters."><input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Repeat new password"><input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" /></Field>
        <div className="btnrow end"><Button auto type="submit" disabled={busy || next.length < 12 || next !== again}>Change password</Button></div>
      </form>
      {mismatch && <p className="errnote" role="alert">The two passwords do not match.</p>}
    </section>
  );
}

function AdminUsers({ meId }: { meId: string }) {
  const { api } = useAuth(); const { run, busy } = useAction();
  const users = useLoad(() => api.admins(), [api]);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [role, setRole] = useState<Role>("viewer");
  const [remove, setRemove] = useState<{ id: string; email: string } | null>(null);
  const add = async (e: FormEvent) => { e.preventDefault(); const ok = await run(async () => { await api.createAdmin(email, password, role); return true; }, "User created"); if (ok) { setEmail(""); setPassword(""); await users.reload(); } };
  return (
    <section className="card settings" aria-labelledby="users-h">
      <h2 id="users-h">Dashboard users</h2>
      <ErrorNote message={users.error} retry={users.reload} />
      <div className="tablewrap"><table className="table"><thead><tr><th>Email</th><th>Role</th><th><span className="sr">Actions</span></th></tr></thead>
        <tbody>{(users.data ?? []).map((u) => (
          <tr key={u.id}><td>{u.email}{u.id === meId && <small>You</small>}</td>
            <td><select aria-label={`Role for ${u.email}`} value={u.role} disabled={u.id === meId} onChange={(e) => run(async () => { await api.setAdminRole(u.id, e.target.value as Role); await users.reload(); }, "Role updated")}><option value="admin">Admin</option><option value="viewer">Staff</option></select></td>
            <td>{u.id !== meId && <Button variant="secondary" auto className="danger" aria-label={`Remove ${u.email}`} onClick={() => setRemove(u)}>Remove</Button>}</td></tr>
        ))}</tbody></table></div>
      <h3 className="addhead">Add a user</h3>
      <form onSubmit={add} noValidate className="formgrid">
        <Field label="Email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
        <Field label="Temporary password" hint="At least 12 characters. Share it privately."><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Role" hint="Staff can look but not change anything."><select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="viewer">Staff</option><option value="admin">Admin</option></select></Field>
        <div className="btnrow end"><Button auto type="submit" disabled={busy || !email || password.length < 12}>Add user</Button></div>
      </form>
      {remove && (
        <Modal title="Remove this user?" onClose={() => setRemove(null)}>
          <p>{remove.email} will no longer be able to sign in.</p>
          <div className="btnrow"><Button variant="secondary" auto onClick={() => setRemove(null)}>Cancel</Button>
            <Button auto className="danger-solid" onClick={async () => { await run(() => api.deleteAdmin(remove.id), "User removed"); setRemove(null); void users.reload(); }}>Remove user</Button></div>
        </Modal>
      )}
    </section>
  );
}
