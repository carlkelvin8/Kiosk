import type { ButtonHTMLAttributes, AnchorHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { useTheme } from "./theme";

const PATHS: Record<string, ReactNode> = {
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  printer: <><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3" /><rect x="7" y="14" width="10" height="7" /></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  save: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, label }: { name: IconName; label?: string }) {
  return (
    <svg className="hx-icon" viewBox="0 0 24 24" role={label ? "img" : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>{PATHS[name]}</svg>
  );
}

type Variant = "primary" | "secondary" | "ghost";
type Common = { variant?: Variant; arrow?: boolean; auto?: boolean; children: ReactNode };
const cls = (v: Variant, auto?: boolean) =>
  `hx-btn${v === "primary" ? "" : ` hx-btn--${v}`}${auto ? " hx-btn--auto" : ""}`;

export function Button({ variant = "primary", arrow, auto, children, className, ...rest }:
  Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={`${cls(variant, auto)} ${className ?? ""}`.trim()}>
      {children}{arrow && <Icon name="arrow" />}
    </button>
  );
}

export function LinkButton({ variant = "primary", arrow, auto, children, className, ...rest }:
  Common & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a {...rest} className={`${cls(variant, auto)} ${className ?? ""}`.trim()}>
      {children}{arrow && <Icon name="arrow" />}
    </a>
  );
}

export function Pill({ selected, children, ...rest }:
  { selected?: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className="hx-pill" aria-pressed={selected}>{children}</button>;
}

export function ThemeToggle({ labels = { toLight: "Switch to light mode", toDark: "Switch to dark mode" } }:
  { labels?: { toLight: string; toDark: string } }) {
  const [theme, , toggle] = useTheme();
  return (
    <button type="button" className="hx-toggle" onClick={toggle}
      aria-label={theme === "dark" ? labels.toLight : labels.toDark}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}

export function Stepper({ step, total = 4 }: { step: number; total?: number }) {
  return (
    <div className="hx-stepper" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="hx-stepper__seg" data-filled={i < step} />
      ))}
    </div>
  );
}

export function Brand({ children }: { children?: ReactNode }) {
  return <span className="hx-brand"><span className="hx-brand__mark" />{children ?? "Ricky Reyes Hair App"}</span>;
}

/** Kiosk header for steps 2-5: brand, "Step N of 4 · Name", theme toggle, progress bar. */
export function Header({ step, name, total = 4, brandProps, stepLabel, brand, toggleLabels }:
  { step: number; name: string; total?: number; brandProps?: HTMLAttributes<HTMLSpanElement>;
    stepLabel?: string; brand?: ReactNode; toggleLabels?: { toLight: string; toDark: string } }) {
  return (
    <header className="hx-header">
      <div className="hx-header__row">
        <span {...brandProps}><Brand>{brand}</Brand></span>
        <div className="hx-header__right">
          <span className="hx-header__step">{stepLabel ?? `Step ${step} of ${total} · ${name}`}</span>
          <ThemeToggle labels={toggleLabels} />
        </div>
      </div>
      <Stepper step={step} total={total} />
    </header>
  );
}

export function Card({ selected, children, ...rest }:
  { selected?: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`hx-card ${rest.className ?? ""}`.trim()} data-selected={selected}>{children}</div>;
}
