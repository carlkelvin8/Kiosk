import { describe, expect, it } from "vitest";
import { DEMO_ADMIN, DEMO_VIEWER, DemoAdminApi } from "./api/demo";
import { deriveStatus, needsAttention, validateSettings } from "./api/types";

const base = new Date("2026-12-07T10:00:00Z");
const iso = (s: number) => new Date(base.getTime() - s * 1000).toISOString();

describe("deriveStatus", () => {
  const k = (s: number | null, rep = "online", retired = false) => ({ lastSeenAt: s === null ? null : iso(s), reportedStatus: rep, retired });
  it("is online under 150 seconds and offline after", () => {
    expect(deriveStatus(k(0), base)).toBe("online");
    expect(deriveStatus(k(149), base)).toBe("online");
    expect(deriveStatus(k(150), base)).toBe("online");
    expect(deriveStatus(k(151), base)).toBe("offline");
  });
  it("is offline when never seen, updating when reported, retired wins", () => {
    expect(deriveStatus(k(null), base)).toBe("offline");
    expect(deriveStatus(k(5, "updating"), base)).toBe("updating");
    expect(deriveStatus(k(500, "updating"), base)).toBe("offline");
    expect(deriveStatus(k(5, "online", true), base)).toBe("retired");
  });
  it("needsAttention covers offline, paper low and printer faults", () => {
    const f = { id: "", name: "", site: "", lastSeenAt: null, version: null, retired: false };
    expect(needsAttention({ ...f, status: "online", printerOk: true, paperLow: false })).toBe(false);
    expect(needsAttention({ ...f, status: "offline", printerOk: true, paperLow: false })).toBe(true);
    expect(needsAttention({ ...f, status: "online", printerOk: true, paperLow: true })).toBe(true);
    expect(needsAttention({ ...f, status: "online", printerOk: false, paperLow: false })).toBe(true);
  });
});

describe("validateSettings", () => {
  const ok = { idleTimeoutS: 60, photoRetentionMin: 15, previewDailyCap: 300, aiMonthlyLimit: 100, defaultLanguage: "en", defaultTheme: "dark" } as const;
  it("accepts defaults and rejects out-of-range or non-integer values", () => {
    expect(validateSettings(ok)).toBeNull();
    for (const bad of [{ idleTimeoutS: 14 }, { idleTimeoutS: 601 }, { idleTimeoutS: 60.5 }, { idleTimeoutS: NaN }, { photoRetentionMin: 4 }, { photoRetentionMin: 61 }, { previewDailyCap: 9 }, { previewDailyCap: 5001 }, { previewDailyCap: 1.5 }, { aiMonthlyLimit: 9 }, { aiMonthlyLimit: 1.5 }]) {
      expect(validateSettings({ ...ok, ...bad })).not.toBeNull();
    }
  });
});

describe("DemoAdminApi", () => {
  it("fleet status follows the clock when a kiosk stops sending heartbeats", async () => {
    let t = base.getTime();
    const api = new DemoAdminApi(() => new Date(t));
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    api.simulateHeartbeat("k1");
    const status = async () => (await api.fleet()).find((k) => k.id === "k1")!.status;
    expect(await status()).toBe("online");
    t += 149_000; expect(await status()).toBe("online");
    t += 2_000; expect(await status()).toBe("offline");
    api.simulateHeartbeat("k1"); expect(await status()).toBe("online");
  });
  it("KPIs are computed from the data, not hardcoded", async () => {
    const api = new DemoAdminApi(() => base);
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const o = await api.overview(); const fleet = await api.fleet(); const days = await api.sessionsByDay(7);
    expect(o.kiosksTotal).toBe(fleet.length);
    expect(o.kiosksOnline).toBe(fleet.filter((k) => k.status === "online" || k.status === "updating").length);
    expect(o.sessionsToday).toBe(days[6].sessions);
    expect(days).toHaveLength(7);
    // the chart covers 7 calendar days; the table covers everything
    expect((await api.sessions(0, 1000)).total).toBeGreaterThanOrEqual(days.reduce((a, d) => a + d.sessions, 0));
    await api.clearSample();
    const after = await api.overview();
    expect(after).toMatchObject({ kiosksTotal: 0, sessionsToday: 0, printsToday: 0, isSample: false });
  });
  it("viewers can read but every write is refused", async () => {
    const api = new DemoAdminApi(() => base);
    await api.signIn(DEMO_VIEWER.email, DEMO_VIEWER.password);
    await expect(api.overview()).resolves.toBeTruthy();
    await expect(api.addKiosk("x", "")).rejects.toThrow("forbidden");
    await expect(api.pushUpdate("2.0")).rejects.toThrow("forbidden");
    await expect(api.saveStyle({ name: "x", category: "MEN", enabled: true })).rejects.toThrow("forbidden");
    await expect(api.saveSettings({ idleTimeoutS: 60, photoRetentionMin: 15, previewDailyCap: 300, aiMonthlyLimit: 100, defaultLanguage: "en", defaultTheme: "dark" })).rejects.toThrow("forbidden");
  });
  it("signed-out calls are refused", async () => {
    const api = new DemoAdminApi(() => base);
    await expect(api.overview()).rejects.toThrow("forbidden");
  });
  it("a new kiosk starts offline with a pairing code, then comes online after its first heartbeat", async () => {
    const api = new DemoAdminApi(() => base);
    await api.signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
    const k = await api.addKiosk("Kiosk 16", "Lobby");
    expect(k.pairingCode).toMatch(/^[A-HJKMNP-Z2-9]{8}$/); expect(k.status).toBe("offline");
    api.simulateHeartbeat(k.id);
    expect((await api.kiosk(k.id)).status).toBe("online");
  });
});

import { creditLevel } from "./api/types";
describe("creditLevel", () => {
  it("warns from 80% and at 100%", () => {
    expect(creditLevel(79, 100)).toBe("ok");
    expect(creditLevel(80, 100)).toBe("low");
    expect(creditLevel(99, 100)).toBe("low");
    expect(creditLevel(100, 100)).toBe("out");
    expect(creditLevel(5, 0)).toBe("out"); // nothing allowed: paused
  });
});
