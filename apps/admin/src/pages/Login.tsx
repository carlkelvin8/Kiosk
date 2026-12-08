import { useId, useState, type FormEvent } from "react";
import { Button, ThemeToggle } from "@hairapp/ui";
import { useAuth } from "../api/context";
import { DEMO_ADMIN } from "../api/demo";
import { Field } from "../components/ui";

export function Login() {
  const { api, setMe } = useAuth();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const pwId = useId();
  const base = import.meta.env.BASE_URL;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { setMe(await api.signIn(email, password)); } catch (err) { setError((err as Error).message); setPassword(""); } finally { setBusy(false); }
  };
  return (
    <div className="loginwrap">
      <aside className="loginhero" aria-label="About Ricky Reyes Hair App">
        <img src={`${base}brand/poster.jpg`} alt="" />
        <h2>Every kiosk, <span>one console.</span></h2>
        <ul>
          <li>Live kiosk status</li>
          <li>Popular hairstyles</li>
          <li>AI preview usage</li>
        </ul>
      </aside>
      <div className="loginside">
        <div className="login-top">
          <span className="login-brand"><img src={`${base}favicon.svg`} alt="" width="72" height="72" />Ricky Reyes Hair App</span>
          <ThemeToggle />
        </div>
        <main className="loginbody">
          <form className="login" onSubmit={submit} noValidate>
            <h1>Sign in</h1>
            <p className="sub">Welcome back. Sign in to manage your kiosks.</p>
            <Field label="Email"><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
            <div className="field">
              <label htmlFor={pwId}>Password</label>
              <div className="pwwrap">
                <input id={pwId} type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="button" className="pwshow" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
              </div>
            </div>
            {error && <p className="errnote" role="alert">{error}</p>}
            <Button type="submit" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</Button>
            {api.demo && <p className="demohint">Demo mode (no server configured). Try <code>{DEMO_ADMIN.email}</code> / <code>{DEMO_ADMIN.password}</code>.</p>}
          </form>
        </main>
        <p className="loginfoot">For salon staff only. Ask your admin if you need access.</p>
      </div>
    </div>
  );
}
