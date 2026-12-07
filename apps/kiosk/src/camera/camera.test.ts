import { afterEach, describe, expect, it, vi } from "vitest";
import { browserCamera, CAMERA_KEY, looksExternal, pickPreferred } from "./types";

const track = (deviceId: string) => ({ stop: vi.fn(), getSettings: () => ({ deviceId }) });
const mkStream = (deviceId = "") => { const t = track(deviceId); return { getTracks: () => [t], getVideoTracks: () => [t] } as unknown as MediaStream; };
const stream = mkStream();
const setMedia = (getUserMedia: unknown, devices?: Array<{ deviceId: string; label: string }>) =>
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: getUserMedia ? { getUserMedia, enumerateDevices: devices ? async () => devices.map((d) => ({ ...d, kind: "videoinput" })) : undefined } : undefined,
  });
afterEach(() => { setMedia(undefined); localStorage.removeItem(CAMERA_KEY); });
const err = (name: string) => Object.assign(new Error("x"), { name });

describe("browser camera", () => {
  it("asks for 640x480 as a hint first, never exact sizes or facingMode", async () => {
    const gum = vi.fn().mockResolvedValue(stream);
    setMedia(gum);
    await browserCamera.start();
    expect(gum).toHaveBeenCalledWith({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  });
  it("falls back to any camera when the hints are rejected", async () => {
    const gum = vi.fn().mockRejectedValueOnce(err("OverconstrainedError")).mockResolvedValueOnce(stream);
    setMedia(gum);
    await expect(browserCamera.start()).resolves.toBe(stream);
    expect(gum).toHaveBeenLastCalledWith({ video: true, audio: false });
  });
  it("does not retry when permission is refused", async () => {
    const gum = vi.fn().mockRejectedValue(err("NotAllowedError"));
    setMedia(gum);
    await expect(browserCamera.start()).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(gum).toHaveBeenCalledTimes(1);
  });
  it("names a browser with no camera API", async () => {
    setMedia(undefined);
    await expect(browserCamera.start()).rejects.toMatchObject({ name: "NoCameraApi" });
  });
  it("switches to the USB camera once labels are readable", async () => {
    const first = mkStream("builtin");
    const usb = mkStream("usb1");
    const gum = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(usb);
    setMedia(gum, [{ deviceId: "builtin", label: "camera2 0, facing back" }, { deviceId: "usb1", label: "camera2 5, facing external" }]);
    await expect(browserCamera.start()).resolves.toBe(usb);
    expect(first.getTracks()[0].stop).toHaveBeenCalled();
    expect(gum).toHaveBeenLastCalledWith({ video: { deviceId: { exact: "usb1" }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  });
  it("opens the picked camera directly", async () => {
    const gum = vi.fn().mockResolvedValue(stream);
    setMedia(gum, []);
    await browserCamera.start("cam9");
    expect(gum).toHaveBeenCalledTimes(1);
    expect(gum).toHaveBeenCalledWith({ video: { deviceId: { exact: "cam9" }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  });
});

describe("camera choice", () => {
  it("spots external cameras by label", () => {
    expect(looksExternal("camera2 5, facing external")).toBe(true);
    expect(looksExternal("USB Camera (0c45:6366)")).toBe(true);
    expect(looksExternal("camera2 1, facing front")).toBe(false);
    expect(looksExternal("camera2 0, facing back")).toBe(false);
  });
  it("prefers the saved camera, then a USB one", () => {
    const devs = [{ deviceId: "a", label: "camera2 0, facing back" }, { deviceId: "b", label: "HD Pro Webcam C920" }];
    expect(pickPreferred(devs, "a")).toBe("a");
    expect(pickPreferred(devs, "gone")).toBe("b");
    expect(pickPreferred(devs.slice(0, 1), null)).toBeUndefined();
  });
});
