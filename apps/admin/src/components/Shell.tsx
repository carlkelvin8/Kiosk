import { useCallback, useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Button, ThemeToggle } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { creditLevel } from "../api/types";
import { Icon, Modal } from "./ui";

/** Sidebar sections, in the order people use them. */
const NAV: Array<{ title: string; links: Array<[string, string, ReactNode]> }> = [
  { title: "Monitor", links: [
    ["/", "Overview", <Icon key="o"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Icon>],
    ["/sessions", "Sessions", <Icon key="s" d="M4 19V9M10 19V5M16 19v-7M22 19H2" />],
    ["/insights", "Insights", <Icon key="i" d="M3 3v18h18M7 15l4-5 3 3 5-7" />],
    ["/usage", "Usage", <Icon key="u" d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />],
  ] },
  { title: "Manage", links: [
    ["/kiosks", "Kiosks", <Icon key="k"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></Icon>],
    ["/hairstyles", "Hairstyles", <Icon key="h"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12" /></Icon>],
  ] },
  { title: "System", links: [
    ["/activity", "Activity", <Icon key="a" d="M12 8v4l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4" />],
    ["/settings", "Settings", <Icon key="t" d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />],
  ] },
];

const SIDE_KEY = "hairapp-admin-side";
const readCollapsed = () => { try { return localStorage.getItem(SIDE_KEY) === "collapsed"; } catch { return false; } };

export function Shell() {
  const { me, api, setMe } = useAuth();
  const initials = (me?.email ?? "?").slice(0, 2).toUpperCase();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [leaving, setLeaving] = useState(false);
  const stay = useCallback(() => setLeaving(false), []);
  const toggle = () => setCollapsed((c) => { try { localStorage.setItem(SIDE_KEY, c ? "open" : "collapsed"); } catch { /* private mode: the choice lasts until reload */ } return !c; });
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <div className="shell" data-side={collapsed ? "collapsed" : "open"}>
      <aside className="side">
        <div className="side-top">
          <span className="brandrow">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="40" height="40" />
            <span className="brandtext"><strong>Ricky Reyes Hair App</strong><small>Admin console</small></span>
            <button type="button" className="sidetoggle" aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed} onClick={toggle}>
              <Icon d={collapsed ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
            </button>
          </span>
          <nav aria-label="Main">
            {NAV.map((group) => (
              <div key={group.title} className="navgroup" role="group" aria-label={group.title}>
                <span className="navtitle" aria-hidden="true">{group.title}</span>
                {group.links.filter(([to]) => to !== "/activity" || me?.role === "admin").map(([to, label, icon]) => (
                  <NavLink key={to} to={to} end={to === "/"} className="navlink" title={collapsed ? label : undefined}>{icon}<span className="navlabel">{label}</span></NavLink>
                ))}
              </div>
            ))}
          </nav>
        </div>
        <div className="me">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <div className="me-text"><span title={me?.email}>{me?.email}</span><small>{me?.role === "admin" ? "Admin" : "Staff (read only)"}</small></div>
          <button type="button" className="signout" aria-label="Sign out" title="Sign out" onClick={() => setLeaving(true)}>
            <Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </button>
        </div>
      </aside>
      <main className="main"><CreditBanner /><Outlet /></main>
      {leaving && (
        <Modal title="Sign out?" onClose={stay}>
          <p>You are signed in as <strong>{me?.email}</strong>. You will need your password to get back in.</p>
          <div className="btnrow end-right">
            <Button variant="secondary" auto onClick={stay}>Cancel</Button>
            <Button auto onClick={async () => { await api.signOut(); setMe(null); }}>Sign out</Button>
          </div>
        </Modal>
      )}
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

/** Fired after a reload or a settings save so the banner updates at once. */
export const CREDITS_CHANGED = "hairapp-credits-changed";

/** Warns every admin page when this month's AI images near the allowance; at 100% the kiosks stop AI previews until a reload. */
export function CreditBanner() {
  const { api } = useAuth();
  const { pathname } = useLocation();
  const a = useLoad(() => api.allowance(), [api, pathname], 60_000);
  const { reload } = a;
  useEffect(() => { const on = () => void reload(); window.addEventListener(CREDITS_CHANGED, on); return () => window.removeEventListener(CREDITS_CHANGED, on); }, [reload]);
  if (!a.data) return null;
  const { used, allowance } = a.data;
  const level = creditLevel(used, allowance);
  if (level === "ok") return null;
  const out = level === "out";
  return (
    <div className={`creditbanner ${out ? "out" : "low"}`} role="status">
      <strong>{out ? "AI credits used up: reload needed" : "AI credits running low"}</strong>
      <span>{used.toLocaleString("en")} of {allowance.toLocaleString("en")} AI images used this month. {out ? "AI previews are paused on every kiosk until credits are reloaded." : `Only ${(allowance - used).toLocaleString("en")} left. Reload credits soon so AI previews keep working.`}</span>
      <NavLink to="/usage">Reload credits</NavLink>
    </div>
  );
}
