import { useEffect, useState } from "react";
import { Button, Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { COLOR_GROUPS, HAIR_COLORS, LENGTHS, TEXTURES, colorById, colorLabel, styleThumb, type ColorGroup, type HairStyle } from "../catalog";
import { HairThumb, Headline, Screen, Split, StepHeader } from "../components/common";

export function Gallery() {
  const { state, deps, selectStyle, selectColor, go, retake } = useSession();
  const t = useT();
  const [styles, setStyles] = useState<HairStyle[] | null>(null);
  const [length, setLength] = useState<string>("any");
  const [texture, setTexture] = useState<string>("any");
  const [group, setGroup] = useState<ColorGroup>(() => colorById(state.colorId).group);

  useEffect(() => { let off = false; deps.catalog.load().then((s) => !off && setStyles(s)).catch(() => !off && setStyles([])); return () => { off = true; }; }, [deps.catalog]);

  const list = (styles ?? [])
    .filter((s) => (length === "any" || s.length === length) && (texture === "any" || s.texture === texture))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  useEffect(() => { if (!state.styleId && styles?.length) selectStyle(styles[0].id); }, [styles, state.styleId, selectStyle]);

  const color = colorById(state.colorId);
  const label = (c: typeof color) => colorLabel(c, t.colorGroups, t.colors);
  const hero = styles?.find((s) => s.id === state.styleId);

  return (
    <Screen name="gallery">
      <StepHeader step={3} name={t.stepNames.styles} />
      <Split top={<>
      <div className="k-titlerow">
        <Headline a={t.styles.h1} b={t.styles.h2} size={60} />
        <button type="button" className="k-pillbtn" onClick={retake}><Icon name="camera" />{t.styles.retake}</button>
      </div></>} main={<>
      <Chips label={t.styles.lengthLabel} value={length} onChange={setLength} options={[["any", t.styles.any], ...LENGTHS.map((l) => [l, t.styles[l]] as [string, string])]} />
      <Chips label={t.styles.textureLabel} value={texture} onChange={setTexture} options={[["any", t.styles.any], ...TEXTURES.map((x) => [x, t.styles[x]] as [string, string])]} />
      <div className="k-grid">
        {styles === null && <p className="lead">{t.styles.loading}</p>}
        {styles && !styles.length && <p className="lead">{t.styles.empty}</p>}
        {styles && styles.length > 0 && !list.length && <p className="lead">{t.styles.noMatch}</p>}
        {list.map((s) => (
          <button key={s.id} className="k-style" aria-pressed={state.styleId === s.id} onClick={() => selectStyle(s.id)}>
            <span className="k-thumb"><HairThumb styleId={s.slug ?? s.id} hair={color.hex} thumbnailUrl={styleThumb(s)} /></span>
            <span className="k-style-name">{s.name}</span>
          </button>
        ))}
      </div></>} bottom={<>
      <div className="stack k-colors" style={{ gap: "1.4rem" }}>
        <div className="k-colorhead"><strong>{t.styles.color}</strong><span data-testid="color-name">{label(color)}</span></div>
        <div className="k-cgroups"><Chips label={t.styles.color} value={group} onChange={(g) => setGroup(g as ColorGroup)} options={COLOR_GROUPS.map((g) => [g, t.colorGroups[g]] as [string, string])} /></div>
        <div className="k-swatches" role="group" aria-label={t.colorGroups[group]}>
          {HAIR_COLORS.filter((c) => c.group === group).map((c) => (
            <button key={c.id} type="button" className="k-swatchbtn" aria-label={label(c)} aria-pressed={state.colorId === c.id} onClick={() => selectColor(c.id)}>
              <span className="k-swatch" style={{ backgroundColor: c.hex }} aria-hidden="true" />
              <span className="k-swatch-name">{c.code ?? c.name}</span>
            </button>
          ))}
        </div>
      </div>
      <Button arrow disabled={!hero} onClick={() => go("result")} style={{ marginTop: "auto" }}>{t.styles.see(hero?.name ?? "")}</Button></>} />
    </Screen>
  );
}

function Chips({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return (
    <div className="k-filter" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className="k-fchip" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}
