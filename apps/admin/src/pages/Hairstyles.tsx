import { useState, type FormEvent } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import type { Category, Style } from "../api/types";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, Field, Modal, useAction } from "../components/ui";

const CATS: Array<["ALL" | Category, string]> = [["ALL", "All"], ["MEN", "Men"], ["WOMEN", "Women"], ["UNISEX", "Unisex"]];

export function Hairstyles() {
  const { api, canEdit } = useAuth();
  const styles = useLoad(() => api.styles(), [api]);
  const [cat, setCat] = useState<"ALL" | Category>("ALL");
  const [edit, setEdit] = useState<Style | "new" | null>(null);
  const [perKiosk, setPerKiosk] = useState<Style | null>(null);
  const [del, setDel] = useState<Style | null>(null);
  const { run } = useAction();
  const list = (styles.data ?? []).filter((s) => cat === "ALL" || s.category === cat);

  return (
    <>
      <TopBar title="Hairstyles" subtitle="The catalog every kiosk shows. Turn styles off everywhere or on specific kiosks.">
        {canEdit && <Button auto onClick={() => setEdit("new")}>Add hairstyle</Button>}
      </TopBar>
      <ErrorNote message={styles.error} retry={styles.reload} />
      <div className="tabs" role="tablist" aria-label="Category">
        {CATS.map(([k, label]) => <button key={k} role="tab" aria-selected={cat === k} className="tab" onClick={() => setCat(k)}>{label}</button>)}
      </div>
      {!styles.loading && list.length === 0 && <Empty>No hairstyles in this category.</Empty>}
      <ul className="stylegrid">
        {list.map((s) => (
          <li key={s.id} className="card stylecard" data-off={!s.enabled}>
            <div className="thumb">{s.thumbnailUrl ? <img src={s.thumbnailUrl} alt="" /> : <span aria-hidden="true">{s.name[0]}</span>}</div>
            <div className="stylemeta"><strong>{s.name}</strong><small>{s.category.charAt(0) + s.category.slice(1).toLowerCase()}</small></div>
            <button type="button" role="switch" aria-checked={s.enabled} aria-label={`${s.name} enabled everywhere`} className="switch" disabled={!canEdit}
              onClick={() => run(async () => { await api.saveStyle({ id: s.id, name: s.name, category: s.category, enabled: !s.enabled, length: s.length, texture: s.texture }); await styles.reload(); })}><span /></button>
            <div className="btnrow tight">
              <Button variant="secondary" auto onClick={() => setPerKiosk(s)}>Kiosks</Button>
              {canEdit && <Button variant="secondary" auto onClick={() => setEdit(s)}>Edit</Button>}
              {canEdit && <Button variant="secondary" auto className="danger" aria-label={`Delete ${s.name}`} onClick={() => setDel(s)}>Delete</Button>}
            </div>
          </li>
        ))}
      </ul>
      {edit && <StyleModal style={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void styles.reload(); }} />}
      {perKiosk && <PerKioskModal style={perKiosk} onClose={() => setPerKiosk(null)} />}
      {del && (
        <Modal title={`Delete ${del.name}?`} onClose={() => setDel(null)}>
          <p>It disappears from every kiosk. Past sessions keep their counts but lose the style name.</p>
          <div className="btnrow"><Button variant="secondary" auto onClick={() => setDel(null)}>Cancel</Button>
            <Button auto className="danger-solid" onClick={async () => { await run(() => api.deleteStyle(del.id), "Hairstyle deleted"); setDel(null); void styles.reload(); }}>Delete</Button></div>
        </Modal>
      )}
    </>
  );
}

function StyleModal({ style, onClose, onSaved }: { style: Style | null; onClose: () => void; onSaved: () => void }) {
  const { api } = useAuth(); const { run, busy } = useAction();
  const [name, setName] = useState(style?.name ?? ""); const [category, setCategory] = useState<Category>(style?.category ?? "UNISEX");
  const [length, setLength] = useState(style?.length ?? ""); const [texture, setTexture] = useState(style?.texture ?? "");
  const [enabled, setEnabled] = useState(style?.enabled ?? true); const [thumb, setThumb] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState("");
  const shown = thumb === undefined ? style?.thumbnailUrl ?? null : thumb;
  const pick = async (f: File | undefined) => {
    if (!f) return; setError("");
    try { setThumb(await api.uploadThumbnail(f)); } catch (e) { setError((e as Error).message); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api.saveStyle({ id: style?.id, name, category, enabled, thumbnailUrl: thumb, length: length || null, texture: texture || null }), "Saved");
    if (r) onSaved();
  };
  return (
    <Modal title={style ? "Edit hairstyle" : "Add hairstyle"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Name"><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="Category"><select value={category} onChange={(e) => setCategory(e.target.value as Category)}><option value="MEN">Men</option><option value="WOMEN">Women</option><option value="UNISEX">Unisex</option></select></Field>
        <Field label="Hair length" hint="Used by the kiosk filter. Leave empty to show under Any only."><select value={length} onChange={(e) => setLength(e.target.value)}><option value="">Not set</option><option value="short">Short</option><option value="medium">Medium</option><option value="long">Long</option></select></Field>
        <Field label="Hair texture"><select value={texture} onChange={(e) => setTexture(e.target.value)}><option value="">Not set</option><option value="straight">Straight</option><option value="wavy">Wavy</option><option value="curly">Curly</option><option value="coily">Coily</option></select></Field>
        <Field label="Thumbnail" hint="PNG, JPEG or WebP, 1 MB at most. Leave empty to use the drawn placeholder.">
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pick(e.target.files?.[0])} />
        </Field>
        {shown && <div className="thumb big"><img src={shown} alt="Thumbnail preview" /></div>}
        {error && <p className="errnote" role="alert">{error}</p>}
        <label className="check"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Enabled on kiosks</label>
        <div className="btnrow"><Button variant="secondary" auto type="button" onClick={onClose}>Cancel</Button><Button auto type="submit" disabled={busy || !name.trim()}>Save</Button></div>
      </form>
    </Modal>
  );
}

function PerKioskModal({ style, onClose }: { style: Style; onClose: () => void }) {
  const { api, canEdit } = useAuth(); const { run } = useAction();
  const fleet = useLoad(() => api.fleet(), [api]);
  const off = useLoad(() => api.disabledKiosks(style.id), [api, style.id]);
  const disabled = new Set(off.data ?? []);
  return (
    <Modal title={`${style.name} on each kiosk`} onClose={onClose}>
      {!style.enabled && <p className="errnote">This style is turned off everywhere, so these settings have no effect until you turn it on.</p>}
      <ErrorNote message={fleet.error || off.error} />
      <ul className="checklist">
        {(fleet.data ?? []).map((k) => (
          <li key={k.id}><label className="check"><input type="checkbox" disabled={!canEdit} checked={!disabled.has(k.id)}
            onChange={(e) => run(async () => { await api.setKioskStyle(style.id, k.id, e.target.checked); await off.reload(); })} /> {k.name} <small>{k.site}</small></label></li>
        ))}
      </ul>
      <div className="btnrow"><Button auto onClick={onClose}>Done</Button></div>
    </Modal>
  );
}
