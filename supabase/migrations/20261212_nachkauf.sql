-- Studio Check: Nachkauf-Liste (Verbrauchsmaterial wie Stifte, Klebezettel, Heftklammern).
-- Einmal im Supabase-Dashboard unter „SQL Editor“ einfügen und „Run“ drücken. Mehrfach ausführen schadet nicht.
-- Braucht vorher supabase/setup.sql (Funktion public.is_admin).

create table if not exists public.supplies (
  id text primary key,
  name text not null,
  unit text not null default 'Stk.',          -- Einheit für den Bestand: Stk., Packung, Box …
  stock numeric,                               -- aktueller Bestand (leer = unbekannt)
  warn_at numeric,                             -- Warnung, sobald der Bestand auf diesen Wert fällt
  every_days integer check (every_days is null or every_days > 0), -- Nachkauf-Intervall in Tagen (leer = kein Intervall)
  last_bought date,                            -- zuletzt nachgekauft
  note text not null default '',               -- z. B. wo bestellen
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.supplies enable row level security;
revoke all on public.supplies from anon;
grant select, insert, update, delete on public.supplies to authenticated;

-- Alle angemeldeten Konten (auch die Theke) dürfen lesen und den Bestand ändern bzw. „nachgekauft“ eintragen.
-- Artikel anlegen und löschen dürfen nur Admins.
drop policy if exists "supplies lesen" on public.supplies;
drop policy if exists "supplies anlegen nur admin" on public.supplies;
drop policy if exists "supplies aendern" on public.supplies;
drop policy if exists "supplies loeschen nur admin" on public.supplies;
create policy "supplies lesen" on public.supplies for select to authenticated using (true);
create policy "supplies anlegen nur admin" on public.supplies for insert to authenticated with check (public.is_admin());
create policy "supplies aendern" on public.supplies for update to authenticated using (true) with check (true);
create policy "supplies loeschen nur admin" on public.supplies for delete to authenticated using (public.is_admin());

-- Startliste (Bestand bewusst leer: beim ersten Mal an der Theke zählen und eintragen)
insert into public.supplies (id, name, unit, warn_at, every_days, sort) values
  ('stifte', 'Stifte (Check-in)', 'Stk.', 5, 60, 1),
  ('klebezettel-gross', 'Klebezettel groß', 'Block', 2, 60, 2),
  ('klebezettel-klein', 'Klebezettel klein', 'Block', 2, 60, 3),
  ('heftklammern', 'Heftklammern', 'Packung', 1, 90, 4)
on conflict (id) do nothing;

-- Live-Abgleich zwischen Geräten
do $$ begin
  alter publication supabase_realtime add table public.supplies;
exception when duplicate_object then null; end $$;
