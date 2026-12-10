import { useMemo } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, createApi, useAuth } from "./api/context";
import type { AdminApi } from "./api/types";
import { Shell } from "./components/Shell";
import { ToastProvider } from "./components/ui";
import { Login } from "./pages/Login";
import { Overview } from "./pages/Overview";
import { Hairstyles } from "./pages/Hairstyles";
import { KioskDetail, Kiosks } from "./pages/Kiosks";
import { Sessions } from "./pages/Sessions";
import { Settings } from "./pages/Settings";
import { Usage } from "./pages/Usage";
import { Insights } from "./pages/Insights";
import { Activity } from "./pages/Activity";
import { Developer } from "./pages/Developer";

function Gate() {
  const { me, ready, canEdit, isDev } = useAuth();
  if (!ready) return <p className="boot" role="status">Loading…</p>;
  if (!me) return <Login />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route path="kiosks" element={<Kiosks />} />
        <Route path="kiosks/:id" element={<KioskDetail />} />
        <Route path="hairstyles" element={<Hairstyles />} />
        <Route path="sessions" element={<Sessions />} />
        <Route path="insights" element={<Insights />} />
        <Route path="usage" element={<Usage />} />
        {canEdit && <Route path="activity" element={<Activity />} />}
        {isDev && <Route path="developer" element={<Developer />} />}
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App({ api }: { api?: AdminApi }) {
  const a = useMemo(() => api ?? createApi(), [api]);
  return <AuthProvider api={a}><ToastProvider><HashRouter><Gate /></HashRouter></ToastProvider></AuthProvider>;
}
