-- ============================================================
-- Migration 009: visitor mode
-- ============================================================
-- A demo account anyone can open from the login page
-- (/auth/visiteur): it belongs to two groups with outings and votes,
-- and the database refuses all of its writes.
--
-- The demo account and its three friends get random, unknown
-- passwords here. /auth/visiteur sets the visitor's real password
-- (DEMO_USER_PASSWORD, server environment only) with the service role;
-- the friends can never sign in.
-- Keep the ids and email in sync with app/src/lib/demo.ts.

-- ── Demo accounts ─────────────────────────────────────────────

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}',
  jsonb_build_object('display_name', u.display_name), now(), now(),
  '', '', '', '', '', '', '', ''
from (values
  ('0d3e0000-0000-4000-8000-00000000d3e0'::uuid, 'visiteur@lyonnight.example', 'Visiteur'),
  ('0d3e0000-0000-4000-8000-0000000000a1'::uuid, 'camille@lyonnight.example', 'Camille'),
  ('0d3e0000-0000-4000-8000-0000000000a2'::uuid, 'ines@lyonnight.example', 'Inès'),
  ('0d3e0000-0000-4000-8000-0000000000a3'::uuid, 'hugo@lyonnight.example', 'Hugo')
) as u(id, email, display_name)
on conflict (id) do nothing;

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
  'email', now(), now(), now()
from auth.users u
where u.id in (
  '0d3e0000-0000-4000-8000-00000000d3e0', '0d3e0000-0000-4000-8000-0000000000a1',
  '0d3e0000-0000-4000-8000-0000000000a2', '0d3e0000-0000-4000-8000-0000000000a3'
)
on conflict do nothing;
-- The on_auth_user_created trigger made their profiles from display_name.

-- ── The visitor can read but not write ────────────────────────

create or replace function public.is_visitor()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.uid()) = '0d3e0000-0000-4000-8000-00000000d3e0'::uuid, false)
$$;

do $$
declare
  t text;
begin
  foreach t in array array['groups', 'group_members', 'group_events', 'event_votes', 'user_events', 'profiles'] loop
    execute format('drop policy if exists "Visitor is read-only (insert)" on public.%I', t);
    execute format('drop policy if exists "Visitor is read-only (update)" on public.%I', t);
    execute format('drop policy if exists "Visitor is read-only (delete)" on public.%I', t);
    execute format('create policy "Visitor is read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_visitor())', t);
    execute format('create policy "Visitor is read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_visitor()) with check (not public.is_visitor())', t);
    execute format('create policy "Visitor is read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_visitor())', t);
  end loop;
end $$;

-- ── Demo groups, outings and votes ────────────────────────────
-- Outings point at exhibitions still on: the scraped concerts and
-- DJ sets are past. Invite codes stay random so nobody can join.

delete from public.groups where id in (
  '0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000b2'
);

insert into public.groups (id, owner_id, nom, description, emoji, privacy) values
  ('0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000a1',
   'Sorties de la promo', 'On choisit ensemble la prochaine sortie du groupe.', '🎓', 'private'),
  ('0d3e0000-0000-4000-8000-0000000000b2', '0d3e0000-0000-4000-8000-00000000d3e0',
   'Musées du dimanche', 'Une expo par mois, le dimanche après-midi.', '🖼️', 'private');
-- trg_auto_add_group_owner added each owner as admin.

insert into public.group_members (group_id, user_id, role, joined_at) values
  ('0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-00000000d3e0', 'member', now() - interval '20 days'),
  ('0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000a2', 'member', now() - interval '19 days'),
  ('0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000a3', 'member', now() - interval '12 days'),
  ('0d3e0000-0000-4000-8000-0000000000b2', '0d3e0000-0000-4000-8000-0000000000a1', 'member', now() - interval '9 days'),
  ('0d3e0000-0000-4000-8000-0000000000b2', '0d3e0000-0000-4000-8000-0000000000a3', 'member', now() - interval '8 days');

with outing(id, group_id, added_by, titre, note, days_ago) as (values
  ('0d3e0000-0000-4000-8000-0000000000c1'::uuid, '0d3e0000-0000-4000-8000-0000000000b1'::uuid, '0d3e0000-0000-4000-8000-0000000000a1'::uuid,
   'Carte blanche à la Compagnie À', 'Spectacle de marionnettes pour adultes, ça vous tente ?', 6),
  ('0d3e0000-0000-4000-8000-0000000000c2', '0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000a2',
   'Voyages en cité', 'Les murs peints des États-Unis, plutôt un samedi en journée.', 4),
  ('0d3e0000-0000-4000-8000-0000000000c3', '0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-00000000d3e0',
   'Le Musée Lumière', 'Pour le prochain soir de pluie.', 2),
  ('0d3e0000-0000-4000-8000-0000000000c4', '0d3e0000-0000-4000-8000-0000000000b2', '0d3e0000-0000-4000-8000-00000000d3e0',
   'Musée d’histoire de Lyon', 'Gadagne, dimanche 14 h ?', 5),
  ('0d3e0000-0000-4000-8000-0000000000c5', '0d3e0000-0000-4000-8000-0000000000b2', '0d3e0000-0000-4000-8000-0000000000a3',
   'Lyon dans la guerre 39-45', 'Compter deux heures.', 3),
  ('0d3e0000-0000-4000-8000-0000000000c6', '0d3e0000-0000-4000-8000-0000000000b2', '0d3e0000-0000-4000-8000-0000000000a1',
   'Qu''est ce que tu fabriques ?', '', 1)
)
insert into public.group_events (id, group_id, added_by, evenement_id, note, added_at)
select o.id, o.group_id, o.added_by,
  (select e.id from public.evenements e where e.titre = o.titre and e.date >= current_date order by e.date limit 1),
  o.note, now() - make_interval(days => o.days_ago)
from outing o;

insert into public.event_votes (group_event_id, user_id, vote) values
  ('0d3e0000-0000-4000-8000-0000000000c1', '0d3e0000-0000-4000-8000-0000000000a1', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c1', '0d3e0000-0000-4000-8000-0000000000a2', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c1', '0d3e0000-0000-4000-8000-0000000000a3', 'maybe'),
  ('0d3e0000-0000-4000-8000-0000000000c1', '0d3e0000-0000-4000-8000-00000000d3e0', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c2', '0d3e0000-0000-4000-8000-0000000000a2', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c2', '0d3e0000-0000-4000-8000-0000000000a1', 'maybe'),
  ('0d3e0000-0000-4000-8000-0000000000c2', '0d3e0000-0000-4000-8000-00000000d3e0', 'not_interested'),
  ('0d3e0000-0000-4000-8000-0000000000c3', '0d3e0000-0000-4000-8000-00000000d3e0', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c3', '0d3e0000-0000-4000-8000-0000000000a3', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c3', '0d3e0000-0000-4000-8000-0000000000a1', 'not_interested'),
  ('0d3e0000-0000-4000-8000-0000000000c4', '0d3e0000-0000-4000-8000-00000000d3e0', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c4', '0d3e0000-0000-4000-8000-0000000000a1', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c5', '0d3e0000-0000-4000-8000-0000000000a3', 'interested'),
  ('0d3e0000-0000-4000-8000-0000000000c5', '0d3e0000-0000-4000-8000-00000000d3e0', 'maybe'),
  ('0d3e0000-0000-4000-8000-0000000000c6', '0d3e0000-0000-4000-8000-0000000000a1', 'interested');

-- ── Scraped venue names ───────────────────────────────────────
-- 45 events from lyon.fr kept the page's "Equipement" or "Lieu Edito"
-- label and its line breaks in lieu_nom.

update public.evenements
set lieu_nom = btrim(regexp_replace(regexp_replace(lieu_nom, '^\s*(Equipement|Lieu Edito)\s+', ''), '\s+', ' ', 'g'))
where lieu_nom ~ '\n';

-- ── Demo groups stay closed ───────────────────────────────────
-- Their invite codes are visible to the visitor; no real account may
-- use one to join and change the demo.

drop policy if exists "Demo groups are closed" on public.group_members;
create policy "Demo groups are closed" on public.group_members
  as restrictive for insert to authenticated
  with check (group_id not in ('0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000b2'));
