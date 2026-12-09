import { describe, expect, it } from "vitest";
import { photoLink, readPhotoLink } from "./link";

const storage = "https://abc.supabase.co";
const token = `x.${btoa(JSON.stringify({ exp: 1_900_000_000 }))}.y`;
const signed = `${storage}/storage/v1/object/sign/results/k1/photo.jpg?token=${token}`;
const info = { style: "Textured crop", colorId: "c-3-0", lang: "fil" as const };
const hashOf = (u: string) => new URL(u).hash;

describe("phone photo link", () => {
  it("round-trips the photo, style and color through the QR address", () => {
    const link = photoLink(signed, storage, "https://kiosk.example/", info);
    expect(link.startsWith("https://kiosk.example/photo.html#")).toBe(true);
    expect(readPhotoLink(hashOf(link), storage)).toMatchObject({ image: signed, style: "Textured crop", lang: "fil", color: { code: "3-0" }, expires: new Date(1_900_000_000_000) });
  });
  it("leaves other addresses alone", () => {
    expect(photoLink("blob:https://kiosk.example/123", storage, "https://kiosk.example/", info)).toBe("blob:https://kiosk.example/123");
    expect(photoLink("https://evil.example/storage/v1/object/sign/a", storage, "https://kiosk.example/", info)).toBe("https://evil.example/storage/v1/object/sign/a");
  });
  it("never shows a picture from anywhere but our storage", () => {
    expect(readPhotoLink("#p=../../../../auth/v1/x", storage)).toBeNull();
    expect(readPhotoLink("#p=%2F%2Fevil.example%2Fa.jpg", storage)?.image ?? storage).toContain(storage);
    expect(readPhotoLink("#s=x", storage)).toBeNull();
  });
});
