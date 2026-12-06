import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initTheme } from "@hairapp/ui";
import "./kiosk.css";
import { App } from "./App";

initTheme({ allowUrl: true }); // ?theme=light|dark wins over storage
// Kiosk: no long-press menu, no pinch/double-tap zoom.
document.addEventListener("contextmenu", (e) => e.preventDefault());
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// Offline support: production builds only, so dev and tests are never served stale files.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); });
}
