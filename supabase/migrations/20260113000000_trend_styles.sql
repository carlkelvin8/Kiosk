-- Two trending hairstyles each for men and women. Photos ship with both apps.
insert into public.hair_styles (slug, name, category, sort_order, hair_length, hair_texture) values
  ('shaggy-wolf-cut','Shaggy wolf cut','MEN',69,'medium','wavy'),
  ('low-taper-flow','Low taper flow','MEN',70,'medium','wavy'),
  ('bouncy-blowout','Bouncy blowout','WOMEN',69,'long','wavy'),
  ('rounded-bob','Rounded bob','WOMEN',70,'short','straight')
on conflict (slug) do nothing;
