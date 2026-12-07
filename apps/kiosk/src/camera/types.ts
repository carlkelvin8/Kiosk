export interface CameraService { start(): Promise<MediaStream> }
/**
 * Front camera at a good size first. Kiosk boards and USB webcams often reject those hints, so on anything but a
 * permission refusal it retries with "any camera". With no camera API at all (old browser, or not HTTPS) the error
 * is named NoCameraApi so staff can see why.
 */
export const browserCamera: CameraService = {
  async start() {
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia) throw Object.assign(new Error("no camera api"), { name: "NoCameraApi" });
    try {
      return await md.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
    } catch (e) {
      if ((e as Error)?.name === "NotAllowedError" || (e as Error)?.name === "SecurityError") throw e;
      return md.getUserMedia({ video: true, audio: false });
    }
  },
};

export interface DetectorSample { video: HTMLVideoElement }
export interface FrameReport { face: boolean; light: boolean; still: boolean }
/** Lightweight in-browser detector behind an interface so it can be swapped. */
export interface FaceCheck { supported: boolean; analyze(s: DetectorSample): Promise<FrameReport> }
