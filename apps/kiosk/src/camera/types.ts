export interface CameraDevice { deviceId: string; label: string }

export interface CameraService {
  /** Opens a camera. With a deviceId it asks for that camera first, otherwise the saved or best-looking one. */
  start(deviceId?: string): Promise<MediaStream>;
  /** Cameras the browser can see (labels only appear after permission was granted). */
  list?(): Promise<CameraDevice[]>;
  /** True for the real browser camera: the scan screen then checks that frames actually arrive. */
  checksFrames?: boolean;
}

export const CAMERA_KEY = "hairappCamera";
export function loadCameraChoice(): string | null { try { return localStorage.getItem(CAMERA_KEY); } catch { return null; } }
export function saveCameraChoice(id: string | null) { try { if (id) localStorage.setItem(CAMERA_KEY, id); else localStorage.removeItem(CAMERA_KEY); } catch { /* private mode */ } }

/** Labels that usually mean a plugged-in camera (Chrome on Android names them "camera2 N, facing external"). */
const EXTERNAL = /usb|uvc|external|webcam|logitech|brio|hd pro|\bc9\d\d\b|\bc[2-6]\d\d\b|elgato|razer|aukey|anker/i;
export function looksExternal(label: string) { return EXTERNAL.test(label) && !/facing (front|back)/i.test(label); }

/** The saved camera if it is still there, else the first one that looks like a USB/external camera. */
export function pickPreferred(devices: CameraDevice[], saved: string | null): string | undefined {
  if (saved && devices.some((d) => d.deviceId === saved)) return saved;
  return devices.find((d) => looksExternal(d.label))?.deviceId;
}

const NO_RETRY = new Set(["NotAllowedError", "SecurityError"]);
const errName = (e: unknown) => (e as Error)?.name ?? "";

/**
 * Safe constraint chain, never "exact" for size: 640x480 first (every UVC camera supports it), then whatever the
 * camera likes, then any camera at all. No facingMode: on kiosk boards it can pick a dead built-in camera that
 * opens without error but never sends a frame.
 */
async function open(md: MediaDevices, deviceId?: string): Promise<MediaStream> {
  const base: MediaTrackConstraints = deviceId ? { deviceId: { exact: deviceId } } : {};
  const chain: Array<MediaTrackConstraints | true> = [{ ...base, width: { ideal: 640 }, height: { ideal: 480 } }, ...(deviceId ? [base] : []), true];
  let last: unknown;
  for (const video of chain) {
    try { return await md.getUserMedia({ video, audio: false }); }
    catch (e) { if (NO_RETRY.has(errName(e))) throw e; last = e; }
  }
  throw last;
}

async function listCameras(md: MediaDevices): Promise<CameraDevice[]> {
  if (!md.enumerateDevices) return [];
  const all = await md.enumerateDevices();
  return all.filter((d) => d.kind === "videoinput").map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
}

const stop = (s: MediaStream) => s.getTracks().forEach((t) => t.stop());
const currentId = (s: MediaStream) => s.getVideoTracks?.()[0]?.getSettings?.().deviceId;

export const browserCamera: CameraService = {
  checksFrames: true,
  async start(deviceId?: string) {
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia) throw Object.assign(new Error("no camera api"), { name: "NoCameraApi" });
    const wanted = deviceId ?? loadCameraChoice() ?? undefined;
    const s = await open(md, wanted);
    if (deviceId) return s;
    // Permission is granted now, so labels are readable: switch to the saved or USB-looking camera if we got another.
    try {
      const pref = pickPreferred(await listCameras(md), loadCameraChoice());
      if (pref && pref !== currentId(s)) {
        stop(s); // Android can only open one camera at a time
        try { return await open(md, pref); } catch { return open(md, wanted); }
      }
    } catch { /* enumerateDevices failed: keep what we have */ }
    return s;
  },
  async list() {
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    return md ? listCameras(md) : [];
  },
};

export interface DetectorSample { video: HTMLVideoElement }
export interface FrameReport { face: boolean; light: boolean; still: boolean }
/** Lightweight in-browser detector behind an interface so it can be swapped. */
export interface FaceCheck { supported: boolean; analyze(s: DetectorSample): Promise<FrameReport> }
