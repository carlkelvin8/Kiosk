import type { HairstylePreviewProvider, PreviewRequest } from "./types";

/** Calls our API, which proxies to the configured external provider. Never logs images. */
export class HttpProvider implements HairstylePreviewProvider {
  constructor(private baseUrl = "/api", private headers: () => Record<string, string> = () => ({})) {}
  async generate({ photo, styleId, colorHex }: PreviewRequest): Promise<Blob> {
    const body = new FormData();
    body.set("photo", photo, "photo.jpg");
    body.set("styleId", styleId);
    body.set("colorHex", colorHex);
    const res = await fetch(`${this.baseUrl}/preview`, { method: "POST", body, headers: this.headers() });
    if (!res.ok) throw new Error(`preview failed (${res.status})`);
    return res.blob();
  }
}
