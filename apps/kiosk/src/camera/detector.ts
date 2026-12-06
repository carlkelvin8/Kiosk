import type { FaceCheck, FrameReport } from "./types";

const LIGHT_MIN = 70; // mean luma (0-255) below this is "too dark"
const MOTION_MAX = 8; // mean abs luma diff per pixel above this is "moving"
const STILL_MS = 1000;

/**
 * Brightness + motion from a tiny canvas sample (real checks).
 * Face: native Shape Detection API when present; otherwise a centre-vs-edge contrast heuristic.
 */
export class BrowserFaceCheck implements FaceCheck {
  supported = true;
  private canvas = document.createElement("canvas");
  private prev: Uint8ClampedArray | null = null;
  private stillSince = 0;
  private native: { detect(i: CanvasImageSource): Promise<unknown[]> } | null = null;

  constructor() {
    this.canvas.width = 64; this.canvas.height = 64;
    const FD = (window as unknown as { FaceDetector?: new (o?: object) => { detect(i: CanvasImageSource): Promise<unknown[]> } }).FaceDetector;
    if (FD) { try { this.native = new FD({ fastMode: true, maxDetectedFaces: 1 }); } catch { this.native = null; } }
  }

  async analyze({ video }: { video: HTMLVideoElement }): Promise<FrameReport> {
    const g = this.canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(video, 0, 0, 64, 64);
    const px = g.getImageData(0, 0, 64, 64).data;
    const luma = new Uint8ClampedArray(64 * 64);
    let sum = 0;
    for (let i = 0; i < luma.length; i++) { const l = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; luma[i] = l; sum += l; }
    const light = sum / luma.length >= LIGHT_MIN;

    let diff = 0;
    if (this.prev) { for (let i = 0; i < luma.length; i++) diff += Math.abs(luma[i] - this.prev[i]); diff /= luma.length; } else diff = 99;
    this.prev = luma;
    const now = performance.now();
    if (diff > MOTION_MAX) this.stillSince = 0; else if (!this.stillSince) this.stillSince = now;
    const still = this.stillSince > 0 && now - this.stillSince >= STILL_MS;

    let face = false;
    if (this.native) { try { face = (await this.native.detect(video)).length > 0; } catch { face = this.heuristic(luma); } }
    else face = this.heuristic(luma);
    return { face, light, still };
  }

  /** Fallback: a face region tends to have more contrast in the centre oval than a flat background. */
  private heuristic(luma: Uint8ClampedArray): boolean {
    const std = (x0: number, x1: number, y0: number, y1: number) => {
      let n = 0, s = 0, s2 = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = luma[y * 64 + x]; n++; s += v; s2 += v * v; }
      const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m));
    };
    return std(20, 44, 14, 50) > 18 && std(0, 10, 0, 64) < 60;
  }
}

/** Test/e2e detector: always reports a good frame. */
export const alwaysReady: FaceCheck = { supported: true, analyze: async () => ({ face: true, light: true, still: true }) };
