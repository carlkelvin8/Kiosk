import { afterEach, describe, expect, it, vi } from "vitest";
import { browserCamera } from "./types";

const stream = {} as MediaStream;
const setMedia = (getUserMedia: unknown) => Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: getUserMedia ? { getUserMedia } : undefined });
afterEach(() => setMedia(undefined));

describe("browser camera", () => {
  it("falls back to any camera when the device rejects the front-camera hints", async () => {
    const gum = vi.fn().mockRejectedValueOnce(Object.assign(new Error("x"), { name: "OverconstrainedError" })).mockResolvedValueOnce(stream);
    setMedia(gum);
    await expect(browserCamera.start()).resolves.toBe(stream);
    expect(gum).toHaveBeenLastCalledWith({ video: true, audio: false });
  });
  it("does not retry when permission is refused", async () => {
    const gum = vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "NotAllowedError" }));
    setMedia(gum);
    await expect(browserCamera.start()).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(gum).toHaveBeenCalledTimes(1);
  });
  it("names a browser with no camera API", async () => {
    setMedia(undefined);
    await expect(browserCamera.start()).rejects.toMatchObject({ name: "NoCameraApi" });
  });
});
