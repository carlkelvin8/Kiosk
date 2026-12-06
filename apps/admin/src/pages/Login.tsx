import { useState, type FormEvent } from "react";
import { Brand, Button, ThemeToggle } from "@hairapp/ui";
import { useAuth } from "../api/context";
import { DEMO_ADMIN } from "../api/demo";
import { Field } from "../components/ui";

export function Login() {
  const { api, setMe } = useAuth();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { setMe(await api.signIn(email, password)); } catch (err) { setError((err as Error).message); setPassword(""); } finally { setBusy(false); }
  };
  return (
    <div className="loginwrap">
      <form className="login" onSubmit={submit} noValidate>
        <div className="login-top"><Brand /><ThemeToggle /></div>
        <h1>Sign in</h1>
        <Field label="Email"><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        {error && <p className="errnote" role="alert">{error}</p>}
        <Button type="submit" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</Button>
        {api.demo && <p className="demohint">Demo mode (no server configured). Try <code>{DEMO_ADMIN.email}</code> / <code>{DEMO_ADMIN.password}</code>.</p>}
      </form>
    </div>
  );
}
