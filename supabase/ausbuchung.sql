-- Studio Check: Ausbuchungsliste (ersetzt die Word-Liste).
-- Einmal im Supabase-Dashboard unter „SQL Editor“ einfügen und „Run“ drücken. Mehrfach ausführen schadet nicht.
-- Setzt supabase/setup.sql voraus (Funktion public.is_admin()).

-- Artikel, die ausgebucht werden können. Pflegen dürfen nur Admins.
create table if not exists public.ausbuch_artikel (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 80),
  einheit text not null default 'Stk.' check (length(einheit) <= 20),
  aktiv boolean not null default true,   -- false = ausgeblendet, alte Einträge bleiben lesbar
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

-- Eine Zeile pro Ausbuchung. Artikelname und Einheit werden mitgespeichert,
-- damit alte Einträge lesbar bleiben, wenn ein Artikel umbenannt oder gelöscht wird.
create table if not exists public.ausbuchungen (
  id uuid primary key default gen_random_uuid(),
  tag date not null default current_date,
  artikel_id uuid references public.ausbuch_artikel(id) on delete set null,
  artikel text not null check (length(trim(artikel)) between 1 and 80),
  menge numeric(10,2) not null check (menge > 0 and menge < 10000),
  einheit text not null default 'Stk.' check (length(einheit) <= 20),
  mitarbeiter text not null check (length(trim(mitarbeiter)) between 1 and 60),
  grund text check (length(grund) <= 60),
  notiz text check (length(notiz) <= 300),
  erstellt_von text default lower(auth.jwt() ->> 'email'),
  created_at timestamptz not null default now()
);
-- Symbol je Artikel (Schlüssel aus ausbuchung.js, z.B. syrup, shaker, coffee); leer = nach Namen raten
alter table public.ausbuch_artikel add column if not exists icon text check (length(icon) <= 20);

create index if not exists ausbuchungen_tag_idx on public.ausbuchungen (tag desc, created_at desc);

alter table public.ausbuch_artikel enable row level security;
alter table public.ausbuchungen enable row level security;

revoke all on public.ausbuch_artikel, public.ausbuchungen from anon;
grant select, insert, update, delete on public.ausbuch_artikel to authenticated;
grant select, insert, update, delete on public.ausbuchungen to authenticated;

-- Artikel: alle angemeldeten Konten lesen, nur Admins ändern
drop policy if exists "artikel lesen" on public.ausbuch_artikel;
drop policy if exists "artikel anlegen nur admin" on public.ausbuch_artikel;
drop policy if exists "artikel aendern nur admin" on public.ausbuch_artikel;
drop policy if exists "artikel loeschen nur admin" on public.ausbuch_artikel;
create policy "artikel lesen" on public.ausbuch_artikel for select to authenticated using (true);
create policy "artikel anlegen nur admin" on public.ausbuch_artikel for insert to authenticated with check (public.is_admin());
create policy "artikel aendern nur admin" on public.ausbuch_artikel for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "artikel loeschen nur admin" on public.ausbuch_artikel for delete to authenticated using (public.is_admin());

-- Ausbuchungen: alle angemeldeten Konten lesen und eintragen.
-- Korrigieren/Löschen: Admins immer, die Theke nur eigene Einträge der letzten 12 Stunden (Tippfehler).
drop policy if exists "ausbuchung lesen" on public.ausbuchungen;
drop policy if exists "ausbuchung eintragen" on public.ausbuchungen;
drop policy if exists "ausbuchung aendern" on public.ausbuchungen;
drop policy if exists "ausbuchung loeschen" on public.ausbuchungen;
create policy "ausbuchung lesen" on public.ausbuchungen for select to authenticated using (true);
create policy "ausbuchung eintragen" on public.ausbuchungen for insert to authenticated
  with check (erstellt_von = lower(auth.jwt() ->> 'email'));
create policy "ausbuchung aendern" on public.ausbuchungen for update to authenticated
  using (public.is_admin() or (erstellt_von = lower(auth.jwt() ->> 'email') and created_at > now() - interval '12 hours'))
  with check (public.is_admin() or erstellt_von = lower(auth.jwt() ->> 'email'));
create policy "ausbuchung loeschen" on public.ausbuchungen for delete to authenticated
  using (public.is_admin() or (erstellt_von = lower(auth.jwt() ->> 'email') and created_at > now() - interval '12 hours'));

-- Startliste, sortiert nach Häufigkeit (Sirups, Proteine, Kaffee); bestehende Artikel bleiben unverändert
insert into public.ausbuch_artikel (name, einheit, sort, icon) values
  ('Natural Power Syrup', 'Stk.', 10, 'syrup'),
  ('Body Lab Syrup', 'Stk.', 20, 'syrup'),
  ('Body Lab Whey Protein', 'Stk.', 30, 'shaker'),
  ('Body Lab Complex Protein', 'Stk.', 40, 'tub'),
  ('Kaffee', 'Stk.', 50, 'coffee'),
  ('Espresso', 'Stk.', 60, 'espresso'),
  ('Barista', 'Stk.', 70, 'milk')
on conflict (name) do nothing;

-- Live-Abgleich zwischen Geräten
do $$ begin
  alter publication supabase_realtime add table public.ausbuch_artikel, public.ausbuchungen;
exception when duplicate_object then null; end $$;
