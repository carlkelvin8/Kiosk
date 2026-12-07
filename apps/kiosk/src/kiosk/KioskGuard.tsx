import { Component, useEffect, useState, type ReactNode } from "react";

/** If rendering crashes, show a calm message and restart instead of a blank screen. */
export class KioskErrorBoundary extends Component<{ children: ReactNode; restartMs?: number; onRestart?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() {
    setTimeout(() => (this.props.onRestart ?? (() => location.reload()))(), this.props.restartMs ?? 4000);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="kiosk-frame k-restart" role="alert">
        <h1>Restarting…</h1>
        <p className="lead">Sandali lang, nire-restart ang kiosk. One moment, the kiosk is restarting.</p>
      </div>
    );
  }
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    const up = () => setOnline(true); const down = () => setOnline(false);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return online;
}

/** Thin banner while the internet is down; previews and sharing need it, the rest keeps working. */
export function OfflineBanner({ text }: { text: string }) {
  const online = useOnline();
  if (online) return null;
  return <div className="k-offline" role="status" data-testid="offline">{text}</div>;
}
