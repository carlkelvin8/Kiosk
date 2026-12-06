import { useEffect, useState } from "react";
import { Button, Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { HAIR_COLORS, type Category, type HairStyle } from "../catalog";
import { HairThumb, Headline, Screen, StepHeader } from "../components/common";

const TABS: Array<{ cat: Category; key: "men" | "women" | "unisex" }> = [
  { cat: "MEN", key: "men" }, { cat: "WOMEN", key: "women" }, { cat: "UNISEX", key: "unisex" },
];

export function Gallery() {
  const { state, deps, selectStyle, selectColor, go, retake } = useSession();
  const t = useT();
  const [styles, setStyles] = useState<HairStyle[] | null>(null);
  const [cat, setCat] = useState<Category>("MEN");

  useEffect(() => { let off = false; deps.catalog.load().then((s) => !off && setStyles(s)).catch(() => !off && setStyles([])); return () => { off = true; }; }, [deps.catalog]);

  const list = (styles ?? []).filter((s) => s.category === cat).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  useEffect(() => { if (!state.styleId && styles?.length) selectStyle((styles.find((s) => s.category === "MEN") ?? styles[0]).id); }, [styles, state.styleId, selectStyle]);

  const color = HAIR_COLORS.find((c) => c.id === state.colorId)!;
  const hero = styles?.find((s) => s.id === state.styleId);

  return (
    <Screen name="gallery">
      <StepHeader step={3} name={t.stepNames.styles} />
      <div className="k-titlerow">
        <Headline a={t.styles.h1} b={t.styles.h2} size={60} />
        <button type="button" className="k-pillbtn" onClick={retake}><Icon name="camera" />{t.styles.retake}</button>
      </div>
      <div className="k-tabs" role="tablist">
        {TABS.map((x) => (
          <button key={x.cat} role="tab" aria-selected={cat === x.cat} className="k-tab" onClick={() => setCat(x.cat)}>{t.styles[x.key]}</button>
        ))}
      </div>
      <div className="k-grid">
        {styles === null && <p className="lead">{t.styles.loading}</p>}
        {styles && !list.length && <p className="lead">{t.styles.empty}</p>}
        {list.map((s) => (
          <button key={s.id} className="k-style" aria-pressed={state.styleId === s.id} onClick={() => selectStyle(s.id)}>
            <span className="k-thumb"><HairThumb styleId={s.slug ?? s.id} hair={color.hex} thumbnailUrl={s.thumbnailUrl} /></span>
            <span className="k-style-name">{s.name}</span>
          </button>
        ))}
      </div>
      <div className="stack" style={{ gap: "1.4rem" }}>
        <div className="k-colorhead"><strong>{t.styles.color}</strong><span>{t.colors[color.id] ?? color.name}</span></div>
        <div className="k-swatches">
          {HAIR_COLORS.map((c) => (
            <button key={c.id} className="k-swatch" aria-label={t.colors[c.id] ?? c.name} aria-pressed={state.colorId === c.id}
              style={{ background: c.hex }} onClick={() => selectColor(c.id)} />
          ))}
        </div>
      </div>
      <Button arrow disabled={!hero} onClick={() => go("result")} style={{ marginTop: "auto" }}>{t.styles.see(hero?.name ?? "")}</Button>
    </Screen>
  );
}
