// Consent copy lives in config (Data Privacy Act): edit here, not in components.
export const CONSENT_ROWS = [
  { icon: "camera", key: "camera" },
  { icon: "clock", key: "delete" },
  { icon: "lock", key: "keep" },
] as const;

export const DEFAULTS = {
  idleMs: 60_000, // overridden by admin Settings in Phase 3
  promptMs: 10_000,
  scanReadyFallbackMs: 6_000,
  countdownSteps: 3,
  countdownStepMs: 800,
};
