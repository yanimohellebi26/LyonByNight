-- ============================================================
-- Migration 012: outings among friends: discussion, who brings
-- what, shared expenses
-- ============================================================
-- Same rule as 010: no public access, only the server routes write here,
-- with the service role key. Messages go with their author's answer and
-- with their outing, so the daily purge deletes them too.
-- The photo of a receipt is never stored: only the lines read on it.

create table if not exists public.sorties_messages (
  id uuid primary key,
  sortie text not null references public.sorties (code) on delete cascade,
  auteur uuid not null references public.sorties_participants (id) on delete cascade,
  texte text not null check (char_length(texte) between 1 and 300),
  cree_le timestamptz not null default now()
);

create index if not exists idx_sorties_messages_sortie on public.sorties_messages (sortie, cree_le);
create index if not exists idx_sorties_messages_auteur on public.sorties_messages (auteur);

alter table public.sorties_messages enable row level security;
revoke all on public.sorties_messages from public, anon, authenticated;
grant select, insert, delete on public.sorties_messages to service_role;

create or replace function public.sorties_plafond_messages()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.sorties where code = new.sortie for update;
  if (select count(*) from public.sorties_messages where sortie = new.sortie) >= 300 then
    raise exception 'discussion_pleine';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sorties_plafond_messages on public.sorties_messages;
create trigger trg_sorties_plafond_messages
  before insert on public.sorties_messages
  for each row execute function public.sorties_plafond_messages();

revoke all on function public.sorties_plafond_messages() from public, anon, authenticated;

-- ── At home, cooking together, picnic ─────────────────────────

alter table public.sorties add column if not exists formule text
  check (formule in ('maison', 'cuisine', 'pique-nique'));

create table if not exists public.sorties_apports (
  id uuid primary key,
  sortie text not null references public.sorties (code) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 60),
  auteur uuid references public.sorties_participants (id) on delete set null,
  -- Who brings it; null while nobody does
  par uuid references public.sorties_participants (id) on delete set null,
  cree_le timestamptz not null default now()
);

create table if not exists public.sorties_depenses (
  id uuid primary key,
  sortie text not null references public.sorties (code) on delete cascade,
  payeur uuid not null references public.sorties_participants (id) on delete cascade,
  libelle text not null check (char_length(libelle) between 1 and 60),
  centimes integer not null check (centimes between 1 and 500000),
  articles jsonb not null default '[]'
    check (jsonb_typeof(articles) = 'array' and jsonb_array_length(articles) <= 60 and char_length(articles::text) <= 8000),
  cree_le timestamptz not null default now()
);

create index if not exists idx_sorties_apports_sortie on public.sorties_apports (sortie, cree_le);
create index if not exists idx_sorties_apports_auteur on public.sorties_apports (auteur);
create index if not exists idx_sorties_apports_par on public.sorties_apports (par);
create index if not exists idx_sorties_depenses_sortie on public.sorties_depenses (sortie, cree_le);
create index if not exists idx_sorties_depenses_payeur on public.sorties_depenses (payeur);

alter table public.sorties_apports enable row level security;
alter table public.sorties_depenses enable row level security;
revoke all on public.sorties_apports, public.sorties_depenses from public, anon, authenticated;
grant select, insert, update, delete on public.sorties_apports, public.sorties_depenses to service_role;

create or replace function public.sorties_plafond_liste()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  perform 1 from public.sorties where code = new.sortie for update;
  if tg_table_name = 'sorties_apports' then
    select count(*) into n from public.sorties_apports where sortie = new.sortie;
  else
    select count(*) into n from public.sorties_depenses where sortie = new.sortie;
  end if;
  if n >= (case when tg_table_name = 'sorties_apports' then 60 else 30 end) then
    raise exception 'liste_pleine';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sorties_plafond_apports on public.sorties_apports;
create trigger trg_sorties_plafond_apports before insert on public.sorties_apports
  for each row execute function public.sorties_plafond_liste();
drop trigger if exists trg_sorties_plafond_depenses on public.sorties_depenses;
create trigger trg_sorties_plafond_depenses before insert on public.sorties_depenses
  for each row execute function public.sorties_plafond_liste();

revoke all on function public.sorties_plafond_liste() from public, anon, authenticated;
