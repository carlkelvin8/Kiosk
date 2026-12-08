import { useState, type FormEvent } from "react";
import { Button } from "@hairapp/ui";
import { useAuth, useLoad } from "../api/context";
import type { Category, Style } from "../api/types";
import { Pager, usePaged } from "../components/Pager";
import { TopBar } from "../components/Shell";
import { Empty, ErrorNote, Field, Icon, Modal, useAction } from "../components/ui";
import { styleThumb } from "../styleThumb";

/** 24 fills every row at 2, 3, 4, 6 and 8 columns. */
const PER_PAGE = 24;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
const CATS: Array<["ALL" | Category, string]> = [["ALL", "All"], ["MEN", "Men"], ["WOMEN", "Women"], ["UNISEX", "Unisex"]];

export function Hairstyles() {
  const { api, canEdit } = useAuth();
  const styles = useLoad(() => api.styles(), [api]);
  const [cat, setCat] = useState<"ALL" | Category>("ALL");
  const [edit, setEdit] = useState<Style | "new" | null>(null);
  const [perKiosk, setPerKiosk] = useState<Style | null>(null);
  const [del, setDel] = useState<Style | null>(null);
  const { run } = useAction();
  const [query, setQuery] = useState("");
  const all = styles.data ?? [];
  const q = query.trim().toLowerCase();
  const list = all.filter((s) => (cat === "ALL" || s.category === cat) && s.name.toLowerCase().includes(q));
  const paged = usePaged(list, PER_PAGE);

  return (
    <>
      <TopBar title="Hairstyles" subtitle="The catalog every kiosk shows. Turn styles off everywhere or on specific kiosks.">
        {canEdit && <Button auto onClick={() => setEdit("new")}>Add hairstyle</Button>}
      </TopBar>
      <ErrorNote message={styles.error} retry={styles.reload} />
      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Category">
          {CATS.map(([k, label]) => <button key={k} role="tab" aria-selected={cat === k} className="tab" onClick={() => { setCat(k); paged.setPage(0); }}>{label}</button>)}
        </div>
        <input type="search" className="search" aria-label="Search hairstyles" placeholder="Search hairstyles" value={query} onChange={(e) => { setQuery(e.target.value); paged.setPage(0); }} />
      </div>
      {!styles.loading && <p className="sub">{list.length} shown · {all.filter((s) => s.enabled).length} of {all.length} on kiosks</p>}
      {!styles.loading && list.length === 0 && <Empty>{q ? "No hairstyles match your search." : "No hairstyles in this category."}</Empty>}
      <div className="stylewrap"><ul className="stylegrid">
        {paged.rows.map((s) => {
          const photo = styleThumb(s);
          return (
            <li key={s.id} className="stylecard" data-off={!s.enabled}>
              <div className="thumb">
                {photo ? <img src={photo} alt="" loading="lazy" /> : <span aria-hidden="true">{s.name[0]}</span>}
                {!s.enabled && <span className="badge">Hidden</span>}
              </div>
              <div className="stylebody">
                <div className="stylehead">
                  <div className="stylemeta"><strong>{s.name}</strong><small>{[s.category, s.length, s.texture].filter(Boolean).map((t) => cap(t!)).join(" · ")}</small></div>
                  <button type="button" role="switch" aria-checked={s.enabled} aria-label={`${s.name} enabled everywhere`} className="switch" disabled={!canEdit}
                    onClick={() => run(async () => { await api.saveStyle({ id: s.id, name: s.name, category: s.category, enabled: !s.enabled, length: s.length, texture: s.texture }); await styles.reload(); })}><span /></button>
                </div>
                <div className="styleactions">
                  <button type="button" className="mini" onClick={() => setPerKiosk(s)}>Kiosks</button>
                  {canEdit && <button type="button" className="mini" onClick={() => setEdit(s)}>Edit</button>}
                  {canEdit && <button type="button" className="mini icon danger" aria-label={`Delete ${s.name}`} title="Delete" onClick={() => setDel(s)}><Icon d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></button>}
                </div>
              </div>
            </li>
          );
        })}
        {canEdit && !styles.loading && paged.page === paged.pages - 1 && (
          <li className="addcard"><button type="button" onClick={() => setEdit("new")}><span aria-hidden="true">+</span>New hairstyle</button></li>
        )}
      </ul></div>
      <Pager {...paged} noun="hairstyles" />
      {edit && <StyleModal style={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={(id) => { if (edit === "new") { setQuery(""); paged.reveal((s) => s.id === id); } setEdit(null); void styles.reload(); }} />}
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

function StyleModal({ style, onClose, onSaved }: { style: Style | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { api } = useAuth(); const { run, busy } = useAction();
  const [name, setName] = useState(style?.name ?? ""); const [category, setCategory] = useState<Category>(style?.category ?? "UNISEX");
  const [length, setLength] = useState(style?.length ?? ""); const [texture, setTexture] = useState(style?.texture ?? "");
  const [enabled, setEnabled] = useState(style?.enabled ?? true); const [thumb, setThumb] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState("");
  const shown = thumb === undefined ? (style ? styleThumb(style) : null) : thumb;
  const pick = async (f: File | undefined) => {
    if (!f) return; setError("");
    try { setThumb(await api.uploadThumbnail(f)); } catch (e) { setError((e as Error).message); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api.saveStyle({ id: style?.id, name, category, enabled, thumbnailUrl: thumb, length: length || null, texture: texture || null }), "Saved");
    if (r) onSaved(r.id);
  };
  return (
    <Modal title={style ? "Edit hairstyle" : "Add hairstyle"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Name"><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="Category"><select value={category} onChange={(e) => setCategory(e.target.value as Category)}><option value="MEN">Men</option><option value="WOMEN">Women</option><option value="UNISEX">Unisex</option></select></Field>
        <Field label="Hair length" hint="Used by the kiosk filter. Leave empty to show under Any only."><select value={length} onChange={(e) => setLength(e.target.value)}><option value="">Not set</option><option value="short">Short</option><option value="medium">Medium</option><option value="long">Long</option></select></Field>
        <Field label="Hair texture"><select value={texture} onChange={(e) => setTexture(e.target.value)}><option value="">Not set</option><option value="straight">Straight</option><option value="wavy">Wavy</option><option value="curly">Curly</option><option value="coily">Coily</option></select></Field>
        <Field label="Thumbnail" hint="PNG, JPEG or WebP, 1 MB at most. Leave empty to keep the current picture.">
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
