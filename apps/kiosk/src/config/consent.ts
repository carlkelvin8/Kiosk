// Consent copy lives in config (Data Privacy Act): edit here, not in components.
export const CONSENT_ROWS = [
  { icon: "camera", key: "camera" },
  { icon: "clock", key: "delete" },
  { icon: "lock", key: "keep" },
] as const;

/**
 * Who answers for this kiosk's data under the Data Privacy Act (RA 10173). Shown in the privacy notice.
 * Override per deployment with VITE_PRIVACY_CONTROLLER, VITE_DPO_NAME, VITE_DPO_EMAIL, VITE_DPO_PHONE.
 */
const env = (k: string) => ((import.meta.env as Record<string, string | undefined>)[k] ?? "").trim();
export const PRIVACY = {
  controller: env("VITE_PRIVACY_CONTROLLER"), // empty: "the salon operating this kiosk"
  dpoName: env("VITE_DPO_NAME"),
  dpoEmail: env("VITE_DPO_EMAIL") || "ajt9222@gmail.com",
  dpoPhone: env("VITE_DPO_PHONE"),
  aiProvider: "OpenAI (United States)",
  shareMinutes: 15, // default photo_retention_min; the server never allows more than 60
};
export type PrivacyInfo = typeof PRIVACY;

export const DEFAULTS = {
  idleMs: 60_000, // overridden by admin Settings in Phase 3
  promptMs: 10_000,
  scanReadyFallbackMs: 6_000,
  countdownSteps: 3,
  countdownStepMs: 800,
};
