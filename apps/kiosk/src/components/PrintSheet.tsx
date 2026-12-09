import { createPortal } from "react-dom";
import { useT } from "../i18n";
import { colorLabel, type HairColor } from "../catalog";

/** The page the customer takes home. Hidden on screen; sits directly under <body> so printing can drop everything else and stay on one page. */
export function PrintSheet({ photo, styleName, color }: { photo: string; styleName: string; color: HairColor }) {
  const t = useT();
  const label = colorLabel(color, t.colorGroups, t.colors);
  return createPortal(
    <div className="k-print-sheet" aria-hidden="true">
      <header>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        <strong>{t.brand}</strong>
      </header>
      <img className="k-print-photo" src={photo} alt="" />
      <dl>
        <div><dt>{t.print.style}</dt><dd>{styleName}</dd></div>
        <div><dt>{t.print.color}</dt><dd><i style={{ background: color.hex }} />{label}</dd></div>
      </dl>
      <footer>
        <strong>{t.print.show}</strong>
        <span>{t.print.note}</span>
        <span>{new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" })}</span>
      </footer>
    </div>,
    document.body,
  );
}
