import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, CATALOG_KEY, IDENTITY_KEY, KioskApi, clearIdentity, loadIdentity, saveIdentity } from "./client";
import { ApiCatalog, ApiSessions } from "./adapters";
import { fleetTick } from "./fleet";

const ID = { id: "11111111-1111-4111-8111-111111111111", secret: "s3cret" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;
const api = () => new KioskApi("https://x.supabase.co/functions/v1/kiosk", loadIdentity);

beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => vi.unstubAllGlobals());

describe("KioskApi", () => {
  it("pairing sends no credentials and returns the identity", async () => {
    fetchMock.mockResolvedValue(json({ kioskId: ID.id, secret: ID.secret, name: "Kiosk 01" }));
    const got = await api().pair("ABCD2345");
    expect(got).toEqual({ id: ID.id, secret: ID.secret, name: "Kiosk 01" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://x.supabase.co/functions/v1/kiosk/pair");
    expect(new Headers(init.headers).has("x-kiosk-secret")).toBe(false);
  });
  it("authenticated calls send the kiosk id and secret", async () => {
    saveIdentity(ID);
    fetchMock.mockResolvedValue(json({ commands: [] }));
    await api().commands();
    const h = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(h.get("x-kiosk-id")).toBe(ID.id); expect(h.get("x-kiosk-secret")).toBe(ID.secret);
  });
  it("refuses authenticated calls when not paired, without touching the network", async () => {
    clearIdentity();
    await expect(api().catalog()).rejects.toMatchObject({ status: 401, code: "not_paired" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("maps server errors and network failures to ApiError", async () => {
    saveIdentity(ID);
    fetchMock.mockResolvedValueOnce(json({ error: "rate_limited" }, 429));
    await expect(api().commands()).rejects.toMatchObject({ status: 429, code: "rate_limited" });
    fetchMock.mockRejectedValueOnce(new TypeError("fail"));
    await expect(api().commands()).rejects.toBeInstanceOf(ApiError);
  });
  it("share uploads the preview as multipart and returns the signed url", async () => {
    saveIdentity(ID);
    fetchMock.mockResolvedValue(json({ url: "https://files/x", expiresAt: "2026-12-07T10:15:00Z" }, 201));
    const r = await api().share(new Blob(["x"], { type: "image/jpeg" }));
    expect(r.url).toBe("https://files/x");
    expect(fetchMock.mock.calls[0][1].body).toBeInstanceOf(FormData);
  });
});

describe("ApiCatalog", () => {
  const styles = [{ id: "a", slug: "a", name: "A", category: "MEN", thumbnailUrl: null, sortOrder: 0 }];
  const settings = { idleTimeoutS: 45, photoRetentionMin: 15, defaultLanguage: "en", defaultTheme: "dark" };
  it("loads, exposes settings and caches the last good copy", async () => {
    saveIdentity(ID);
    fetchMock.mockResolvedValue(json({ styles, settings }));
    const c = new ApiCatalog(api());
    expect(await c.load()).toEqual(styles);
    expect(c.settings()?.idleTimeoutS).toBe(45);
    expect(localStorage.getItem(CATALOG_KEY)).toContain('"slug":"a"');
  });
  it("falls back to the cached catalog when the network is down", async () => {
    saveIdentity(ID);
    localStorage.setItem(CATALOG_KEY, JSON.stringify({ styles, settings }));
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await new ApiCatalog(api()).load()).toEqual(styles);
  });
  it("throws when offline with no cache (the gallery shows its empty state)", async () => {
    saveIdentity(ID); localStorage.removeItem(CATALOG_KEY);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await expect(new ApiCatalog(api()).load()).rejects.toBeInstanceOf(ApiError);
  });
});

describe("sessions and fleet", () => {
  it("session logging never throws into the UI when the server is down", async () => {
    saveIdentity(ID);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(() => new ApiSessions(api()).log({ startedAt: "2026-12-07T10:00:00Z", endedAt: "2026-12-07T10:01:00Z", styleId: null, colorHex: null, printed: false, sentToPhone: false })).not.toThrow();
    await Promise.resolve();
  });
  it("heartbeat reports uptime and applies reload/update commands", async () => {
    saveIdentity(ID);
    localStorage.removeItem("hairappAck");
    fetchMock.mockResolvedValue(json({ ok: true, commands: [{ id: "1", type: "restart" }, { id: "2", type: "update" }] }));
    const h = { reload: vi.fn(), onUpdate: vi.fn() };
    await fleetTick(api(), 1_000_000, h, 1_000_000 + 90_500);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ status: "online", uptime: 91 });
    expect(h.reload).toHaveBeenCalledTimes(1); expect(h.onUpdate).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1); // commands ride on the heartbeat: no second request
    // the ids are acknowledged on the next beat, even after a page reload in between
    await fleetTick(api(), 1_000_000, { reload() {}, onUpdate() {} }, 1_000_000 + 91_000);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).ack).toEqual(["1", "2"]);
  });
  it("tells the UI when the server no longer accepts this kiosk", async () => {
    saveIdentity(ID);
    fetchMock.mockResolvedValue(json({ error: "unauthorized" }, 401));
    const h = { reload: vi.fn(), onUpdate: vi.fn(), onUnauthorized: vi.fn() };
    await fleetTick(api(), 0, h);
    expect(h.onUnauthorized).toHaveBeenCalled();
  });
  it("session events queue while offline, keep one id, and send once online", async () => {
    saveIdentity(ID); localStorage.removeItem("hairappSessionQueue");
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const log = new ApiSessions(api());
    log.log({ startedAt: "2026-12-07T10:00:00Z", endedAt: "2026-12-07T10:01:00Z", styleId: null, colorHex: null, printed: false, sentToPhone: false });
    await new Promise((r) => setTimeout(r, 10));
    const queued = JSON.parse(localStorage.getItem("hairappSessionQueue")!);
    expect(queued).toHaveLength(1); expect(queued[0].id).toMatch(/^[0-9a-f-]{36}$/);
    fetchMock.mockReset(); fetchMock.mockResolvedValue(json({ ok: true }, 201));
    await log.flush();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).id).toBe(queued[0].id);
    expect(JSON.parse(localStorage.getItem("hairappSessionQueue")!)).toHaveLength(0);
  });
  it("heartbeat carries the printer and paper flags set by staff", async () => {
    saveIdentity(ID); localStorage.removeItem("hairappAck");
    localStorage.setItem("hairappHw", JSON.stringify({ printerOk: false, paperLow: true }));
    fetchMock.mockResolvedValue(json({ ok: true, commands: [] }));
    await fleetTick(api(), 0, { reload() {}, onUpdate() {} });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ printerOk: false, paperLow: true });
    localStorage.removeItem("hairappHw");
  });
  it("a corrupt acknowledgement store never breaks the heartbeat", async () => {
    saveIdentity(ID); localStorage.setItem("hairappAck", "{oops");
    fetchMock.mockResolvedValue(json({ ok: true, commands: [] }));
    await fleetTick(api(), 0, { reload() {}, onUpdate() {} });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).ack).toEqual([]);
  });
  it("a server that rejects an event as invalid does not block the queue behind it", async () => {
    saveIdentity(ID);
    const bad = { id: "11111111-1111-4111-8111-111111111111", startedAt: "x", endedAt: "x", styleId: null, colorHex: null, printed: false, sentToPhone: false };
    const good = { ...bad, id: "22222222-2222-4222-8222-222222222222", startedAt: "2026-12-07T10:00:00Z", endedAt: "2026-12-07T10:01:00Z" };
    localStorage.setItem("hairappSessionQueue", JSON.stringify([bad, good]));
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => (JSON.parse(init.body as string).id === bad.id ? json({ error: "invalid_startedAt" }, 400) : json({ ok: true }, 201)));
    new ApiSessions(api()); // flushes on creation
    await new Promise((r) => setTimeout(r, 30));
    expect(JSON.parse(localStorage.getItem("hairappSessionQueue")!)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("a failing heartbeat is swallowed", async () => {
    saveIdentity(ID);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await expect(fleetTick(api(), 0, { reload() {}, onUpdate() {} })).resolves.toBeUndefined();
  });
  it("asks the browser to keep storage when a pairing is saved, so it is not wiped", () => {
    const persist = vi.fn().mockResolvedValue(true);
    Object.defineProperty(navigator, "storage", { value: { persist }, configurable: true });
    try { saveIdentity(ID); expect(persist).toHaveBeenCalledTimes(1); expect(loadIdentity()).toEqual(ID); }
    finally { Object.defineProperty(navigator, "storage", { value: undefined, configurable: true }); }
    expect(() => saveIdentity(ID)).not.toThrow(); // unsupported browsers still save the pairing
  });
  it("identity helpers survive corrupt storage", () => {
    localStorage.setItem(IDENTITY_KEY, "{oops");
    expect(loadIdentity()).toBeNull();
  });
});
