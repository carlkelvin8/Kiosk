export interface CameraService { start(): Promise<MediaStream> }
export const browserCamera: CameraService = {
  start: () => navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false }),
};

export interface DetectorSample { video: HTMLVideoElement }
export interface FrameReport { face: boolean; light: boolean; still: boolean }
/** Lightweight in-browser detector behind an interface so it can be swapped. */
export interface FaceCheck { supported: boolean; analyze(s: DetectorSample): Promise<FrameReport> }
