import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initTheme } from "@hairapp/ui";
import "./kiosk.css";
import { App } from "./App";

initTheme({ allowUrl: true }); // ?theme=light|dark wins over storage
// Kiosk: no long-press menu, no pinch/double-tap zoom.
document.addEventListener("contextmenu", (e) => e.preventDefault());
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
