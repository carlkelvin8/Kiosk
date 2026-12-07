import type { ReactNode } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Brand, ThemeToggle } from "@hairapp/ui";
import { useAuth } from "../api/context";
import { Icon } from "./ui";

const NAV: Array<[string, string, ReactNode]> = [
  ["/", "Overview", <Icon key="o"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Icon>],
  ["/kiosks", "Kiosks", <Icon key="k"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></Icon>],
  ["/hairstyles", "Hairstyles", <Icon key="h"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12" /></Icon>],
  ["/sessions", "Sessions", <Icon key="s" d="M4 19V9M10 19V5M16 19v-7M22 19H2" />],
  ["/insights", "Insights", <Icon key="i" d="M3 3v18h18M7 15l4-5 3 3 5-7" />],
  ["/usage", "Usage", <Icon key="u" d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />],
  ["/activity", "Activity", <Icon key="a" d="M12 8v4l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4" />],
  ["/settings", "Settings", <Icon key="t" d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />],
];

export function Shell() {
  const { me, api, setMe } = useAuth();
  const initials = (me?.email ?? "?").slice(0, 2).toUpperCase();
  return (
    <div className="shell">
      <aside className="side">
        <div className="side-top">
          <span className="brandrow"><Brand /><span className="tag">Admin</span></span>
          <nav aria-label="Main">
            {NAV.filter(([to]) => to !== "/activity" || me?.role === "admin").map(([to, label, icon]) => (
              <NavLink key={to} to={to} end={to === "/"} className="navlink">{icon}{label}</NavLink>
            ))}
          </nav>
        </div>
        <div className="me">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <div className="me-text"><span title={me?.email}>{me?.email}</span><small>{me?.role === "admin" ? "Admin" : "Staff (read only)"}</small></div>
          <button type="button" className="linkbtn" onClick={async () => { await api.signOut(); setMe(null); }}>Sign out</button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}

export function TopBar({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="top">
      <div><h1>{title}</h1>{subtitle && <p className="sub">{subtitle}</p>}</div>
      <div className="actions">{children}<ThemeToggle /></div>
    </div>
  );
}
