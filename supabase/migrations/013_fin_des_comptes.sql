-- ============================================================
-- Migration 013: the end of the accounts
-- ============================================================
-- The site has had no accounts since December 2026: everything works
-- without signing up, and outings live in the `sorties` tables (010, 012),
-- which this migration does not touch. What the accounts left behind goes.
--
-- IRREVERSIBLE: it deletes every account of the project, with its profile,
-- groups, votes and events. Before running it, once:
--   1. put online the version of the site whose /api/keepalive reads
--      `evenements` (it used to read `groups`);
--   2. take a backup if anything in these tables has to be kept.
-- Afterwards, take the paragraph about the old accounts out of the legal
-- notice (app/src/app/[locale]/mentions-legales).

begin;

-- ── Groups, votes, events and profiles ────────────────────────

drop table if exists
  public.event_votes,
  public.group_events,
  public.group_members,
  public.groups,
  public.user_events,
  public.profiles;

-- Functions of migrations 005 to 011 that only served those tables.
-- The cascade takes the trigger that made a profile for each new account.
drop function if exists public.handle_new_user() cascade;
drop function if exists public.auto_add_group_owner();
drop function if exists public.rejoindre_groupe(text);
drop function if exists public.get_user_group_ids(uuid);
drop function if exists public.is_group_admin(uuid, uuid);
drop function if exists public.is_visitor();

-- ── Accounts ──────────────────────────────────────────────────
-- Identities and sessions go with them (on delete cascade).

delete from auth.users;

-- No new one. The setting "Allow new users to sign up" has to be turned off
-- too (Authentication > Sign In / Providers): this is the second lock.
create or replace function public.inscriptions_fermees()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'inscriptions_fermees';
end;
$$;

-- Creating the trigger checks this right; firing it does not.
revoke all on function public.inscriptions_fermees() from public, anon, authenticated;

drop trigger if exists trg_inscriptions_fermees on auth.users;
create trigger trg_inscriptions_fermees
  before insert on auth.users
  for each row execute function public.inscriptions_fermees();

-- ── Technical table of PostGIS ────────────────────────────────
-- spatial_ref_sys belongs to supabase_admin: its rights cannot be revoked
-- from here, nor row level security turned on. A trigger keeps it read-only
-- for the public roles.

create or replace function public.lecture_seule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'lecture_seule' using errcode = '42501';
  end if;
  return null;
end;
$$;

revoke all on function public.lecture_seule() from public, anon, authenticated;

drop trigger if exists trg_lecture_seule on public.spatial_ref_sys;
create trigger trg_lecture_seule
  before insert or update or delete or truncate on public.spatial_ref_sys
  for each statement execute function public.lecture_seule();

commit;
