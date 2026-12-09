-- The last four unisex hairstyles of the client's request.
insert into public.hair_styles (slug, name, category, sort_order, hair_length, hair_texture) values
  ('feathered-cut','Feathered cut','UNISEX',31,'medium','wavy'),
  ('disconnected-cut','Disconnected cut','UNISEX',32,'short','straight'),
  ('punk-hawk','Punk hawk','UNISEX',33,'short','straight'),
  ('mushroom-cut','Mushroom cut','UNISEX',34,'short','straight')
on conflict (slug) do nothing;
