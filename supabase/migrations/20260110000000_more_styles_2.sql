-- Twelve more hairstyles (48 in all). Photos ship with both apps.
insert into public.hair_styles (slug, name, category, sort_order, hair_length, hair_texture) values
  ('mid-fade','Mid fade','MEN',15,'short','straight'),
  ('caesar-cut','Caesar cut','MEN',16,'short','straight'),
  ('high-and-tight','High and tight','MEN',17,'short','straight'),
  ('spiky-hair','Spiky hair','MEN',18,'short','straight'),
  ('long-flow','Long flow','MEN',19,'long','wavy'),
  ('dreadlocks','Dreadlocks','MEN',20,'long','coily'),
  ('french-bob','French bob','WOMEN',15,'short','straight'),
  ('box-braids','Box braids','WOMEN',16,'long','coily'),
  ('high-ponytail','High ponytail','WOMEN',17,'long','straight'),
  ('messy-bun','Messy bun','WOMEN',18,'long','wavy'),
  ('long-curls','Long curls','WOMEN',19,'long','curly'),
  ('sleek-straight','Sleek straight','WOMEN',20,'long','straight')
on conflict (slug) do nothing;
