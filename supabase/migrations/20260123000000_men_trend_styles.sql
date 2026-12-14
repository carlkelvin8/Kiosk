-- Four trending men's hairstyles requested by the client. Photos ship with both apps.
insert into public.hair_styles (slug, name, category, sort_order, hair_length, hair_texture) values
  ('curly-perm-taper','Curly perm taper','MEN',79,'short','curly'),
  ('morgan-spike','Morgan spike','MEN',80,'short','straight'),
  ('piecey-texture-cut','Piecey texture cut','MEN',81,'medium','wavy'),
  ('leslie-cut','Leslie cut','MEN',82,'medium','wavy')
on conflict (slug) do nothing;
