-- ============================================================
-- Migration 014: one daily cap on billed calls, for all servers
-- ============================================================
-- The assistant, the receipts and the Google ratings call billed services.
-- Each server of the site counts in its own memory; this table is the count
-- they share (app/src/lib/chat/daily-cap.ts). It holds a number a day and
-- nothing about the visitors. Until it exists, the caps per server apply.
-- It only adds: nothing already there is changed. It does not need 013, and can
-- be run before it.

create table if not exists public.appels_payants (
  service text not null check (service in ('chat', 'ticket', 'avis')),
  jour date not null,
  nombre integer not null check (nombre > 0),
  primary key (service, jour)
);

alter table public.appels_payants enable row level security;
revoke all on public.appels_payants from public, anon, authenticated;
grant select, insert, update on public.appels_payants to service_role;

-- Counts one call and answers true, or false once the cap of the day is
-- reached. One statement: two servers at the same time cannot both take the last.
create or replace function public.compter_appel(p_service text, p_plafond integer)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_plafond <= 0 then
    return false;
  end if;
  insert into public.appels_payants as a (service, jour, nombre)
  values (p_service, (now() at time zone 'Europe/Paris')::date, 1)
  on conflict (service, jour) do update set nombre = a.nombre + 1 where a.nombre < p_plafond;
  return found;
end;
$$;

revoke all on function public.compter_appel(text, integer) from public, anon, authenticated;
grant execute on function public.compter_appel(text, integer) to service_role;
