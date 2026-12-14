import { useCallback, useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Button, ThemeToggle } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import { creditLevel, type BranchCredit } from "../api/types";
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

const DEV_LINK: [string, string, ReactNode] = ["/developer", "Developer", <Icon key="d" d="M8 9l-4 3 4 3M16 9l4 3-4 3M14 5l-4 14" />];

const SIDE_KEY = "hairapp-admin-side";
const readCollapsed = () => { try { return localStorage.getItem(SIDE_KEY) === "collapsed"; } catch { return false; } };

export function Shell() {
  const { me, api, setMe, canEdit, isDev } = useAuth();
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
                {[...group.links, ...(group.title === "System" && isDev ? [DEV_LINK] : [])].filter(([to]) => to !== "/activity" || canEdit).map(([to, label, icon]) => (
                  <NavLink key={to} to={to} end={to === "/"} className="navlink" title={collapsed ? label : undefined}>{icon}<span className="navlabel">{label}</span></NavLink>
                ))}
              </div>
            ))}
          </nav>
        </div>
        <div className="me">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <div className="me-text"><span title={me?.email}>{me?.email}</span><small>{me?.role === "developer" ? "Developer" : me?.role === "admin" ? "Admin" : "Staff (read only)"}</small></div>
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

/** Fired after a reload, a request or a settings save so the banners update at once. */
export const CREDITS_CHANGED = "hairapp-credits-changed";
export const creditsChanged = () => window.dispatchEvent(new Event(CREDITS_CHANGED));

/** Branch credits, refreshed every minute, on page change and right after a reload or request. */
export function useCredits() {
  const { api } = useAuth();
  const { pathname } = useLocation();
  const c = useLoad(() => api.credits(), [api, pathname], 60_000);
  const { reload } = c;
  useEffect(() => { const on = () => void reload(); window.addEventListener(CREDITS_CHANGED, on); return () => window.removeEventListener(CREDITS_CHANGED, on); }, [reload]);
  return c;
}

/**
 * Warns every admin page when a branch's AI images near its monthly allowance; at 100% that branch's kiosks stop AI previews
 * until the developer reloads it. The developer also sees the reload requests waiting for them.
 */
export function CreditBanner() {
  const { isDev, canEdit } = useAuth();
  const c = useCredits();
  if (!c.data) return null;
  const hit = c.data.filter((b) => creditLevel(b.used, b.allowance) !== "ok");
  const waiting = c.data.filter((b) => b.request);
  const out = hit.filter((b) => creditLevel(b.used, b.allowance) === "out");
  const unrequested = hit.filter((b) => !b.request);
  const label = (b: BranchCredit) => `${b.branch} (${b.used.toLocaleString("en")} of ${b.allowance.toLocaleString("en")})`;
  return (
    <>
      {isDev && waiting.length > 0 && (
        <div className="creditbanner dev" role="status">
          <strong>{waiting.length === 1 ? "1 reload request waiting" : `${waiting.length} reload requests waiting`}</strong>
          <span>{waiting.map((b) => `${b.branch}: ${b.request!.images.toLocaleString("en")} images`).join(" · ")}</span>
          <NavLink to="/developer">Review requests</NavLink>
        </div>
      )}
      {hit.length > 0 && (
        <div className={`creditbanner ${out.length ? "out" : "low"}`} role="status">
          <strong>{out.length ? "AI credits used up: reload needed" : "AI credits running low"}</strong>
          <span>
            {out.length > 0 && <>AI previews are paused at {out.map(label).join(", ")}. </>}
            {hit.length > out.length && <>Running low at {hit.filter((b) => !out.includes(b)).map(label).join(", ")}. </>}
            {isDev ? "Add images on the Developer page." : unrequested.length === 0 ? "Reload requested. Waiting for the developer." : canEdit ? "Request a reload so AI previews keep working." : "Ask an admin to request a reload so AI previews keep working."}
          </span>
          {!isDev && <NavLink to="/usage">{unrequested.length && canEdit ? "Request reload" : "See status"}</NavLink>}
          {isDev && <NavLink to="/developer">Reload</NavLink>}
        </div>
      )}
    </>
  );
}
