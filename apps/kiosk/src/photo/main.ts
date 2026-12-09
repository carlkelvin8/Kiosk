// The page a customer's phone opens from the QR code. Kept apart from the kiosk app: no camera, pairing or lockdown.
import { en } from "../i18n/en";
import { fil } from "../i18n/fil";
import { colorLabel } from "../colors";
import { readPhotoLink } from "./link";
import "./photo.css";

const info = readPhotoLink(location.hash, import.meta.env.VITE_SUPABASE_URL);
const t = info?.lang === "fil" ? fil : en;
document.documentElement.lang = info?.lang ?? "en";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Array<Node | string>) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const main = document.getElementById("photo")!;
main.append(el("header", {}, el("img", { src: `${import.meta.env.BASE_URL}favicon.svg`, alt: "" }), el("h1", {}, t.brand)));
const gone = () => el("p", { className: "gone" }, t.photo.gone);

if (!info) {
  main.append(gone());
} else {
  const picture = el("img", { className: "picture", alt: info.style });
  const save = el("button", { type: "button" }, t.photo.save);
  const detail = (label: string, ...value: Array<Node | string>) => el("div", {}, el("dt", {}, label), el("dd", {}, ...value));
  const details = el("dl", {});
  if (info.style) details.append(detail(t.print.style, info.style));
  if (info.color) {
    const dot = el("i", {});
    dot.style.background = info.color.hex;
    details.append(detail(t.print.color, dot, colorLabel(info.color, t.colorGroups, t.colors)));
  }
  const content = el("div", { className: "content" }, picture, details, save, el("p", { className: "hint" }, t.photo.hold));
  if (info.expires) content.append(el("p", { className: "until" }, t.photo.until(info.expires.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }))));
  content.append(el("footer", {}, el("strong", {}, t.print.show), el("span", {}, t.print.note)));
  picture.addEventListener("error", () => content.replaceWith(gone()));
  picture.src = info.image;
  main.append(content);

  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      const response = await fetch(info.image);
      if (!response.ok) { content.replaceWith(gone()); return; }
      const blob = await response.blob();
      const file = new File([blob], `ricky-reyes-look.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }); // the phone's own sheet offers "Save to Photos"
      } else {
        const url = URL.createObjectURL(blob);
        el("a", { href: url, download: file.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") location.href = info.image; // plain picture, so it can still be saved by hand
    } finally {
      save.disabled = false;
    }
  });
}
