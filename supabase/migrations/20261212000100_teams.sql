-- Phase 5a: team workspaces, seats and invites.

-- 10 Workspace: a logo, stored in the images bucket under {workspace}/logo/.
alter table public.workspaces add column if not exists logo_path text;

-- Paid seats are owners and editors, plus editor invites still waiting (48a counts them).
create or replace function public.seats_used(ws uuid) returns int
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.members where workspace_id = ws and role in ('owner', 'editor'))::int
       + (select count(*) from public.invites where workspace_id = ws and role = 'editor'
            and accepted_at is null and expires_at > now())::int
$$;
revoke all on function public.seats_used(uuid) from public, anon;
grant execute on function public.seats_used(uuid) to authenticated;

-- 48b: no new paid seat past the limit. Personal workspaces are for one person.
create or replace function public.guard_seats() returns trigger
language plpgsql security definer set search_path = public as $$
declare w public.workspaces;
begin
  select * into w from public.workspaces where id = new.workspace_id;
  if w.kind = 'personal' then
    if tg_table_name = 'invites' then raise exception 'personal_workspace' using errcode = '42501'; end if;
    if new.user_id <> w.owner_id then raise exception 'personal_workspace' using errcode = '42501'; end if;
  end if;
  if w.seat_limit is null or new.role = 'viewer' then return new; end if;
  if tg_table_name = 'members' and tg_op = 'UPDATE' and old.role in ('owner', 'editor') then return new; end if;
  if public.seats_used(new.workspace_id) >= w.seat_limit then
    raise exception 'seat_limit' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists guard_seats on public.members;
create trigger guard_seats before insert or update of role on public.members
  for each row execute function public.guard_seats();
drop trigger if exists guard_seats on public.invites;
create trigger guard_seats before insert on public.invites
  for each row execute function public.guard_seats();

-- One live invite per email per workspace.
create unique index if not exists invites_one_live on public.invites (workspace_id, lower(email)) where accepted_at is null;
