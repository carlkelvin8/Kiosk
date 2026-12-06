-- Demo data for development and demos. Kiosks are flagged is_sample so the dashboard can show a
-- "Sample data" chip and an admin can remove them in one click (public.clear_sample_data()).
insert into public.hair_styles (slug, name, category, sort_order) values
  ('textured-crop','Textured crop','MEN',0), ('side-part','Side part','MEN',1), ('taper-fade','Taper fade','MEN',2),
  ('pompadour','Pompadour','MEN',3), ('buzz-cut','Buzz cut','MEN',4), ('undercut','Undercut','MEN',5),
  ('layered-bob','Layered bob','WOMEN',0), ('curtain-bangs','Curtain bangs','WOMEN',1), ('long-layers','Long layers','WOMEN',2),
  ('pixie-cut','Pixie cut','WOMEN',3), ('shag','Shag','WOMEN',4), ('wolf-cut','Wolf cut','WOMEN',5),
  ('mullet','Mullet','UNISEX',0), ('curly-top','Curly top','UNISEX',1), ('bowl-cut','Bowl cut','UNISEX',2),
  ('slick-back','Slick back','UNISEX',3), ('messy-waves','Messy waves','UNISEX',4), ('shaved-sides','Shaved sides','UNISEX',5)
on conflict (slug) do nothing;

insert into public.kiosks (name, site, version, reported_status, printer_ok, paper_low, is_sample, last_seen_at)
select 'Kiosk ' || lpad(n::text, 2, '0'),
  (array['SM Megamall','Greenbelt 5','Ayala Malls Cloverleaf','Robinsons Galleria','SM North EDSA'])[1 + (n % 5)],
  case when n in (4, 9) then '1.3.2' else '1.4.0' end,
  case when n = 6 then 'updating' else 'online' end,
  n <> 11, n in (3, 13), true,
  case when n in (7, 12) then now() - interval '3 hours'          -- offline
       when n = 15 then now() - interval '2 days'                 -- long offline
       else now() - (n || ' seconds')::interval end               -- online
from generate_series(1, 15) n
where not exists (select 1 from public.kiosks where is_sample);

-- ~7 days of anonymous sample sessions (random values are per-row, drawn from arrays).
with k as (select array_agg(id) as ids from public.kiosks where is_sample),
     st as (select array_agg(id) as ids from public.hair_styles),
     r as (
       select now() - power(random(), 1.6) * interval '6.9 days' as ts, random() as rk, random() as rs, random() as rc,
              random() as rp, random() as rh, random() as rd
       from generate_series(1, 420)
     )
insert into public.session_events (kiosk_id, started_at, ended_at, style_id, color_hex, printed, sent_to_phone)
select k.ids[1 + floor(r.rk * cardinality(k.ids))::int], r.ts, r.ts + make_interval(secs => 60 + floor(r.rd * 120)),
       st.ids[1 + floor(r.rs * cardinality(st.ids))::int],
       (array['#1B1512','#4A2F20','#8A4B2A','#C9B28A','#8E2A4D','#B8BCC8'])[1 + floor(r.rc * 6)::int],
       r.rp < 0.35, r.rh < 0.25
from r, k, st;
