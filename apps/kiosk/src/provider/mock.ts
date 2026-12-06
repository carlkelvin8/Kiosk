import type { HairstylePreviewProvider, PreviewRequest } from "./types";

/** Returns the photo with a tinted hair-shaped overlay on the top of the head (placeholder, not real AI). */
export class MockProvider implements HairstylePreviewProvider {
  constructor(private delayMs = 1200) {}
  async generate({ photo, colorHex }: PreviewRequest): Promise<Blob> {
    await new Promise((r) => setTimeout(r, this.delayMs));
    const bmp = await createImageBitmap(photo);
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext("2d")!;
    g.drawImage(bmp, 0, 0);
    g.globalAlpha = 0.55;
    g.fillStyle = colorHex;
    g.beginPath();
    g.ellipse(c.width / 2, c.height * 0.3, c.width * 0.27, c.height * 0.2, 0, Math.PI, 0);
    g.ellipse(c.width / 2, c.height * 0.3, c.width * 0.27, c.height * 0.2, 0, 0, Math.PI, true);
    g.fill();
    bmp.close?.();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.9));
  }
}
