-- More hairstyles for men and women. The AI preview works from the style name, so no photo is needed;
-- until an admin uploads one, the kiosk shows a drawn placeholder.
insert into public.hair_styles (slug, name, category, sort_order, hair_length, hair_texture) values
  ('crew-cut','Crew cut','MEN',6,'short','straight'),
  ('french-crop','French crop','MEN',7,'short','straight'),
  ('quiff','Quiff','MEN',8,'short','wavy'),
  ('faux-hawk','Faux hawk','MEN',9,'short','straight'),
  ('comb-over','Comb over','MEN',10,'short','straight'),
  ('two-block','Two block','MEN',11,'short','straight'),
  ('middle-part','Middle part','MEN',12,'medium','straight'),
  ('curly-fringe','Curly fringe','MEN',13,'short','curly'),
  ('man-bun','Man bun','MEN',14,'long','wavy'),
  ('butterfly-cut','Butterfly cut','WOMEN',6,'long','wavy'),
  ('long-bob','Long bob','WOMEN',7,'medium','straight'),
  ('beach-waves','Beach waves','WOMEN',8,'long','wavy'),
  ('hime-cut','Hime cut','WOMEN',9,'long','straight'),
  ('blunt-bob','Blunt bob','WOMEN',10,'short','straight'),
  ('wispy-bangs','Wispy bangs','WOMEN',11,'medium','straight'),
  ('face-framing-layers','Face-framing layers','WOMEN',12,'long','straight'),
  ('c-curl','C-curl','WOMEN',13,'medium','wavy'),
  ('curly-shag','Curly shag','WOMEN',14,'medium','curly')
on conflict (slug) do nothing;
