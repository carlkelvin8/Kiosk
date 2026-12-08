-- Demo data for development and demos. Kiosks are flagged is_sample so the dashboard can show a
-- "Sample data" chip and an admin can remove them in one click (public.clear_sample_data()).
insert into public.hair_styles (slug, name, category, sort_order) values
  ('textured-crop','Textured crop','MEN',0), ('side-part','Side part','MEN',1), ('taper-fade','Taper fade','MEN',2),
  ('pompadour','Pompadour','MEN',3), ('buzz-cut','Buzz cut','MEN',4), ('undercut','Undercut','MEN',5),
  ('layered-bob','Layered bob','WOMEN',0), ('curtain-bangs','Curtain bangs','WOMEN',1), ('long-layers','Long layers','WOMEN',2),
  ('pixie-cut','Pixie cut','WOMEN',3), ('shag','Shag','WOMEN',4), ('wolf-cut','Wolf cut','WOMEN',5),
  ('mullet','Mullet','UNISEX',0), ('curly-top','Curly top','UNISEX',1), ('bowl-cut','Bowl cut','UNISEX',2),
  ('slick-back','Slick back','UNISEX',3), ('messy-waves','Messy waves','UNISEX',4), ('shaved-sides','Shaved sides','UNISEX',5),
  ('crew-cut','Crew cut','MEN',6),
  ('french-crop','French crop','MEN',7),
  ('quiff','Quiff','MEN',8),
  ('faux-hawk','Faux hawk','MEN',9),
  ('comb-over','Comb over','MEN',10),
  ('two-block','Two block','MEN',11),
  ('middle-part','Middle part','MEN',12),
  ('curly-fringe','Curly fringe','MEN',13),
  ('man-bun','Man bun','MEN',14),
  ('butterfly-cut','Butterfly cut','WOMEN',6),
  ('long-bob','Long bob','WOMEN',7),
  ('beach-waves','Beach waves','WOMEN',8),
  ('hime-cut','Hime cut','WOMEN',9),
  ('blunt-bob','Blunt bob','WOMEN',10),
  ('wispy-bangs','Wispy bangs','WOMEN',11),
  ('face-framing-layers','Face-framing layers','WOMEN',12),
  ('c-curl','C-curl','WOMEN',13),
  ('curly-shag','Curly shag','WOMEN',14),
  ('mid-fade','Mid fade','MEN',15),
  ('caesar-cut','Caesar cut','MEN',16),
  ('high-and-tight','High and tight','MEN',17),
  ('spiky-hair','Spiky hair','MEN',18),
  ('long-flow','Long flow','MEN',19),
  ('dreadlocks','Dreadlocks','MEN',20),
  ('french-bob','French bob','WOMEN',15),
  ('box-braids','Box braids','WOMEN',16),
  ('high-ponytail','High ponytail','WOMEN',17),
  ('messy-bun','Messy bun','WOMEN',18),
  ('long-curls','Long curls','WOMEN',19),
  ('sleek-straight','Sleek straight','WOMEN',20)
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
