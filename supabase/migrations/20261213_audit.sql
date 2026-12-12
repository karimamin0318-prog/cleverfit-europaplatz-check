-- Studio Check: Schutzregeln aus dem Audit vom 12.12.2026.
-- Einmal im Supabase-Dashboard unter „SQL Editor“ einfügen und „Run“ drücken. Mehrfach ausführen schadet nicht.
-- Braucht vorher setup.sql, ausbuchung.sql und 20261212_nachkauf.sql.
-- auth.uid() ist im SQL Editor leer: dort gelten die Regeln nicht, nur für Konten aus der App.

-- Nachkauf: Die Theke darf nur Bestand und Kaufdatum ändern. Name, Einheit, Warnwert, Intervall, Notiz und Reihenfolge nur Admins.
create or replace function public.supplies_schutz() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.id, new.name, new.unit, new.warn_at, new.every_days, new.note, new.sort)
         is distinct from (old.id, old.name, old.unit, old.warn_at, old.every_days, old.note, old.sort) then
    raise exception 'Nur Admins dürfen Nachkauf-Artikel ändern (die Theke nur Bestand und Kaufdatum).';
  end if;
  return new;
end $$;
drop trigger if exists supplies_schutz on public.supplies;
create trigger supplies_schutz before update on public.supplies for each row execute function public.supplies_schutz();

-- Nachkauf − / +: Bestand als Differenz ändern, damit zwei Geräte gleichzeitig zählen können
create or replace function public.supply_step(p_id text, p_delta numeric) returns numeric
language sql security invoker set search_path = public as $$
  update public.supplies set stock = greatest(0, coalesce(stock, 0) + p_delta), updated_at = now() where id = p_id returning stock;
$$;
revoke all on function public.supply_step(text, numeric) from public, anon;
grant execute on function public.supply_step(text, numeric) to authenticated;

-- Ausbuchung: Zeitpunkt und Verfasser setzt die Datenbank, nicht das Gerät.
-- Sonst könnte ein Eintrag „aus der Zukunft“ die 12-Stunden-Grenze für die Theke aushebeln.
create or replace function public.ausbuchung_schutz() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.created_at := now();
      new.erstellt_von := lower(auth.jwt() ->> 'email');
    else
      new.created_at := old.created_at;
      new.erstellt_von := old.erstellt_von;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ausbuchung_schutz on public.ausbuchungen;
create trigger ausbuchung_schutz before insert or update on public.ausbuchungen for each row execute function public.ausbuchung_schutz();
