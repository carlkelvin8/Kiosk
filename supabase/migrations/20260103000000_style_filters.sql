-- Kiosk gallery filters: hair length and texture (null = shown only under "Any").
alter table public.hair_styles
  add column hair_length  text check (hair_length  in ('short', 'medium', 'long')),
  add column hair_texture text check (hair_texture in ('straight', 'wavy', 'curly', 'coily'));

update public.hair_styles h set hair_length = v.l, hair_texture = v.t
from (values
  ('textured-crop','short','wavy'), ('side-part','short','straight'), ('taper-fade','short','straight'),
  ('pompadour','short','wavy'), ('buzz-cut','short','straight'), ('undercut','short','straight'),
  ('layered-bob','medium','straight'), ('curtain-bangs','medium','wavy'), ('long-layers','long','straight'),
  ('pixie-cut','short','straight'), ('shag','medium','wavy'), ('wolf-cut','medium','wavy'),
  ('mullet','medium','straight'), ('curly-top','short','curly'), ('bowl-cut','short','straight'),
  ('slick-back','short','straight'), ('messy-waves','medium','wavy'), ('shaved-sides','short','coily')
) as v(slug, l, t) where h.slug = v.slug;
