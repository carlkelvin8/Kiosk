import { useEffect, useRef, useState } from "react";
import { Button, Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { COLOR_GROUPS, HAIR_COLORS, LENGTHS, TEXTURES, colorById, colorLabel, forAudience, styleThumb, type Audience, type ColorGroup, type HairStyle } from "../catalog";
import { HairThumb, Headline, Screen, Split, StepHeader } from "../components/common";

export function Gallery() {
  const { state, deps, selectStyle, selectColor, selectAudience, go, retake } = useSession();
  const t = useT();
  const [styles, setStyles] = useState<HairStyle[] | null>(null);
  const [length, setLength] = useState<string>("any");
  const [texture, setTexture] = useState<string>("any");
  const [more, setMore] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState<ColorGroup>(() => colorById(state.colorId).group);

  useEffect(() => { let off = false; deps.catalog.load().then((s) => !off && setStyles(s)).catch(() => !off && setStyles([])); return () => { off = true; }; }, [deps.catalog]);

  const list = (styles ?? [])
    .filter((s) => forAudience(s, state.audience))
    .filter((s) => (length === "any" || s.length === length) && (texture === "any" || s.texture === texture))
    .sort(byAudience(state.audience));
  // A new filter starts at the top of the list.
  useEffect(() => { if (grid.current) grid.current.scrollTop = 0; }, [state.audience, length, texture]);
  const active = Number(length !== "any") + Number(texture !== "any");
  // The selection is always one of the styles on screen, so the button never names a hidden one.
  const shown = list.map((s) => s.id).join(",");
  useEffect(() => {
    const ids = shown ? shown.split(",") : [];
    if (ids.length && !ids.includes(state.styleId ?? "")) selectStyle(ids[0]);
  }, [shown, state.styleId, selectStyle]);

  const color = colorById(state.colorId);
  const label = (c: typeof color) => colorLabel(c, t.colorGroups, t.colors);
  const hero = list.find((s) => s.id === state.styleId);

  return (
    <Screen name="gallery">
      <StepHeader step={3} name={t.stepNames.styles} />
      <Split top={<>
      <div className="k-titlerow">
        <Headline a={t.styles.h1} b={t.styles.h2} size={60} />
        <button type="button" className="k-pillbtn" onClick={retake}><Icon name="camera" />{t.styles.retake}</button>
      </div></>} main={<>
      <div className="k-filters">
      <div className="k-filterbar">
        <div className="k-tabs" role="group" aria-label={t.styles.audienceLabel}>
          {([["all", t.styles.everyone], ["MEN", t.styles.men], ["WOMEN", t.styles.women]] as const).map(([v, text]) => (
            <button key={v} type="button" className="k-tab" aria-pressed={state.audience === v} onClick={() => selectAudience(v)}>{text}</button>
          ))}
        </div>
        <button type="button" className="k-morebtn" aria-expanded={more} data-active={active > 0} onClick={() => setMore((m) => !m)}>
          {t.styles.filters}{active > 0 && <b>{active}</b>}
        </button>
      </div>
      {more && <>
        <Chips label={t.styles.lengthLabel} value={length} onChange={setLength} options={[["any", t.styles.any], ...LENGTHS.map((l) => [l, t.styles[l]] as [string, string])]} />
        <Chips label={t.styles.textureLabel} value={texture} onChange={setTexture} options={[["any", t.styles.any], ...TEXTURES.map((x) => [x, t.styles[x]] as [string, string])]} />
      </>}
      {list.length > 0 && <p className="k-resultline"><strong>{t.styles.count(list.length)}</strong>{list.length > 8 && <span>{t.styles.swipe}</span>}</p>}
      </div>
      <div className="k-grid" ref={grid}>
        {styles === null && <p className="lead">{t.styles.loading}</p>}
        {styles && !styles.length && <p className="lead">{t.styles.empty}</p>}
        {styles && styles.length > 0 && !list.length && <p className="lead">{t.styles.noMatch}</p>}
        {list.map((s) => (
          <button key={s.id} className="k-style" aria-pressed={state.styleId === s.id} onClick={() => selectStyle(s.id)}>
            <span className="k-thumb"><HairThumb styleId={s.slug ?? s.id} hair={color.hex} thumbnailUrl={styleThumb(s)} /></span>
            <span className="k-style-name" data-long={/[^ -]{11}/.test(s.name) || undefined}>{s.name}</span>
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

/** When browsing for men or women, their own styles come first and unisex ones follow. */
const byAudience = (audience: Audience) => (a: HairStyle, b: HairStyle) =>
  (audience === "all" ? 0 : Number(a.category === "UNISEX") - Number(b.category === "UNISEX")) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0);

function Chips({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return (
    <div className="k-filter" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className="k-fchip" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}
