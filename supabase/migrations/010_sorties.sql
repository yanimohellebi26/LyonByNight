-- ============================================================
-- Migration 010: outings shared by a link, without an account
-- ============================================================
-- No public access at all: row level security is on, there is no policy,
-- and the anon and authenticated roles have no privilege. Only the server
-- routes read and write here, with the service role key; they decide who
-- may do what (app/src/lib/sorties/service.ts).
-- The limits below repeat those of app/src/lib/sorties/types.ts, as a
-- second lock.

create table if not exists public.sorties (
  -- 65 random bits, in base 32
  code text primary key check (code ~ '^[0-9a-hjkmnp-tv-z]{13}$'),
  -- SHA-256 of the organiser's key; the key itself is never stored
  cle_hash text not null check (cle_hash ~ '^[0-9a-f]{64}$'),

  titre text not null check (char_length(titre) between 1 and 80),
  mot text not null default '' check (char_length(mot) <= 300),
  organisateur text not null check (char_length(organisateur) between 1 and 24),
  organisateur_id uuid not null,
  evenement jsonb check (evenement is null or char_length(evenement::text) <= 1000),

  heure text check (heure ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  dates date[] not null check (cardinality(dates) between 1 and 7),
  lieux jsonb not null default '[]'
    check (jsonb_typeof(lieux) = 'array' and jsonb_array_length(lieux) <= 5 and char_length(lieux::text) <= 6000),

  date_retenue date,
  lieu_retenu text check (char_length(lieu_retenu) <= 80),
  close boolean not null default false,
  revision integer not null default 0,

  -- Last day the page can be read: 30 days after the outing
  expire_le date not null,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);

create index if not exists idx_sorties_expire_le on public.sorties (expire_le);
create index if not exists idx_sorties_cree_le on public.sorties (cree_le);

create table if not exists public.sorties_participants (
  id uuid primary key,
  sortie text not null references public.sorties (code) on delete cascade,
  -- SHA-256 of the key kept by that person's browser
  cle_hash text not null check (cle_hash ~ '^[0-9a-f]{64}$'),
  prenom text not null check (char_length(prenom) between 1 and 24),
  reponse text not null check (reponse in ('oui', 'peut-etre', 'non')),
  vote_dates date[] not null default '{}' check (cardinality(vote_dates) <= 7),
  vote_lieux text[] not null default '{}'
    check (cardinality(vote_lieux) <= 5 and char_length(array_to_string(vote_lieux, '')) <= 500),
  cree_le timestamptz not null default now()
);

-- Two people cannot carry the same name on one page; also serves lookups by outing.
create unique index if not exists idx_sorties_participants_prenom
  on public.sorties_participants (sortie, lower(prenom));

-- ── Closed to everyone but the server ─────────────────────────

alter table public.sorties enable row level security;
alter table public.sorties_participants enable row level security;

revoke all on public.sorties, public.sorties_participants from public, anon, authenticated;
grant select, insert, update, delete on public.sorties, public.sorties_participants to service_role;

-- ── Caps that hold whatever the number of servers ─────────────

create or replace function public.sorties_plafond_jour()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.sorties where cree_le > now() - interval '1 day') >= 1000 then
    raise exception 'sorties_trop';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sorties_plafond_jour on public.sorties;
create trigger trg_sorties_plafond_jour
  before insert on public.sorties
  for each row execute function public.sorties_plafond_jour();

create or replace function public.sorties_plafond_participants()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Locks the outing, so that two simultaneous answers are counted one after the other.
  perform 1 from public.sorties where code = new.sortie for update;
  if (select count(*) from public.sorties_participants where sortie = new.sortie) >= 60 then
    raise exception 'sortie_complete';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sorties_plafond_participants on public.sorties_participants;
create trigger trg_sorties_plafond_participants
  before insert on public.sorties_participants
  for each row execute function public.sorties_plafond_participants();

-- ── Deletion 30 days after the outing ─────────────────────────
-- Called every day by /api/keepalive. Answers go with their outing.

create or replace function public.purger_sorties()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.sorties where expire_le < (now() at time zone 'Europe/Paris')::date;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.purger_sorties() from public, anon, authenticated;
grant execute on function public.purger_sorties() to service_role;
revoke all on function public.sorties_plafond_jour() from public, anon, authenticated;
revoke all on function public.sorties_plafond_participants() from public, anon, authenticated;
