-- Bolder hairstyles requested by the client. Photos ship with both apps.
insert into public.hair_styles (slug, name, category, sort_order, hair_length, hair_texture) values
  ('warrior-cut','Warrior cut','MEN',71,'short','straight'),
  ('blowout-taper','Blowout taper','MEN',72,'medium','wavy'),
  ('mod-cut','Mod cut','MEN',73,'medium','straight'),
  ('line-design-fade','Line design fade','MEN',74,'short','straight'),
  ('korean-leaf-cut','Korean leaf cut','MEN',75,'medium','straight'),
  ('wavy-mullet','Wavy mullet','MEN',76,'medium','wavy'),
  ('braided-top-fade','Braided top fade','MEN',77,'short','coily'),
  ('v-shape-fade','V-shape fade','MEN',78,'short','straight'),
  ('hush-cut','Hush cut','WOMEN',71,'medium','straight'),
  ('mermaid-waves','Mermaid waves','WOMEN',72,'long','wavy'),
  ('bubble-ponytail','Bubble ponytail','WOMEN',73,'long','straight'),
  ('claw-clip-updo','Claw clip updo','WOMEN',74,'medium','wavy'),
  ('wolf-bob','Wolf bob','WOMEN',75,'short','wavy'),
  ('braided-ponytail','Braided ponytail','WOMEN',76,'long','straight'),
  ('half-up-space-buns','Half-up space buns','WOMEN',77,'long','straight'),
  ('butterfly-bob','Butterfly bob','WOMEN',78,'short','wavy')
on conflict (slug) do nothing;
