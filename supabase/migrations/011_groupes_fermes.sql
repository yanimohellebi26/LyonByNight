-- ============================================================
-- Migration 011: private groups are entered with their code only
-- ============================================================
-- Before: anyone signed in could insert themselves into any group, with any
-- role, and two functions told anyone which groups a person belongs to.
-- The policies of migration 008 keep working: they always pass auth.uid().

-- Each function now answers only about the person who asks.
create or replace function public.get_user_group_ids(p_user_id uuid)
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select group_id from public.group_members where user_id = p_user_id and p_user_id = auth.uid();
$$;

create or replace function public.is_group_admin(p_group_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_user_id = auth.uid() and exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_user_id and role = 'admin'
  );
$$;

-- No direct insertion any more. The owner is still added by the trigger of migration 007.
drop policy if exists "Authenticated join group" on public.group_members;

-- The only way in: the invitation code, always as a plain member.
create or replace function public.rejoindre_groupe(p_code text)
returns table (id uuid, nom text, emoji text, deja_membre boolean)
language plpgsql security definer
set search_path = ''
as $$
declare
  g record;
  n integer;
begin
  if auth.uid() is null or public.is_visitor() then
    raise exception 'interdit' using errcode = '42501';
  end if;
  select x.id, x.nom, x.emoji into g from public.groups x where x.invite_code = upper(trim(p_code));
  if g.id is null or g.id in ('0d3e0000-0000-4000-8000-0000000000b1', '0d3e0000-0000-4000-8000-0000000000b2') then
    return;
  end if;
  insert into public.group_members (group_id, user_id, role)
  select g.id, auth.uid(), 'member'
  where not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid());
  get diagnostics n = row_count;
  return query select g.id, g.nom, g.emoji, n = 0;
end;
$$;

revoke all on function public.rejoindre_groupe(text) from public, anon;
grant execute on function public.rejoindre_groupe(text) to authenticated;

-- Names are shown to the person and to the members of the same groups.
drop policy if exists "Public read profiles" on public.profiles;
create policy "Self and group members read profiles" on public.profiles for select
  using (
    auth.uid() = user_id
    or user_id in (
      select m.user_id from public.group_members m
      where m.group_id in (select public.get_user_group_ids(auth.uid()))
    )
  );
