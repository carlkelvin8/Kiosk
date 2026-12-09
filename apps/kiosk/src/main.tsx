import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initTheme } from "@hairapp/ui";
import "./kiosk.css";
import { App } from "./App";
import { installLockdown } from "./kiosk/lockdown";
import { installRecovery } from "./kiosk/recovery";
import { KioskErrorBoundary } from "./kiosk/KioskGuard";

initTheme({ allowUrl: true }); // ?theme=light|dark wins over storage
const params = new URLSearchParams(location.search);
// Kiosk lockdown and self-healing run in real builds; ?unlock=1 turns the lockdown off for staff and support.
if (import.meta.env.PROD) {
  if (params.get("unlock") !== "1") installLockdown();
  installRecovery();
} else {
  document.addEventListener("contextmenu", (e) => e.preventDefault());
}
createRoot(document.getElementById("root")!).render(<StrictMode><KioskErrorBoundary><App /></KioskErrorBoundary></StrictMode>);

// The startup logo stays up for a moment so it is seen, then fades out.
const splash = document.getElementById("splash");
if (splash) setTimeout(() => { splash.style.opacity = "0"; setTimeout(() => splash.remove(), 600); }, import.meta.env.PROD ? 1400 : 300);

// Offline support: production builds only, so dev and tests are never served stale files.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); });
}
