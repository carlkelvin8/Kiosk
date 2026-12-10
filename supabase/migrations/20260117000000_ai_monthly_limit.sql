-- Monthly AI image allowance. The admin dashboard warns at 80% and 100% so credits get reloaded in time.
insert into public.settings (key, value) values ('ai_monthly_limit', '100') on conflict do nothing;
