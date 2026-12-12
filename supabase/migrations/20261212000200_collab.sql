-- Phase 5b: notifications (26), and the events that make them; realtime for live canvases (42).

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  workspace_id uuid references public.workspaces on delete cascade,
  actor_id uuid references auth.users on delete set null,
  kind text not null check (kind in ('comment', 'reply', 'reaction', 'lock', 'join')),
  text text not null,
  href text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "mark own read" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Only read_at changes from the app.
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.person_name(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), initcap(split_part(u.email, '@', 1)), 'Someone')
  from auth.users u left join public.profiles p on p.user_id = u.id where u.id = uid
$$;
revoke all on function public.person_name(uuid) from public, anon, authenticated;

-- Where a bento lives: its moodboard or project, with a name and a link.
create or replace function public.bento_place(b uuid, out ws uuid, out title text, out href text, out owner uuid)
language sql stable security definer set search_path = public as $$
  select coalesce(m.workspace_id, p.workspace_id),
         coalesce(m.name, p.name),
         case when m.id is not null then '/m/' || m.id else '/p/' || p.id end,
         coalesce(m.created_by, p.created_by)
  from public.bentos x
  left join public.moodboards m on m.id = x.moodboard_id
  left join public.projects p on p.id = x.project_id
  where x.id = b
$$;
revoke all on function public.bento_place(uuid) from public, anon, authenticated;

-- A comment tells the thread's people and whoever made the board; a reply says so.
create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare pl record; who text := public.person_name(new.author_id); root uuid := coalesce(new.parent_id, new.id);
begin
  select * into pl from public.bento_place(new.bento_id);
  insert into public.notifications (user_id, workspace_id, actor_id, kind, text, href)
  select distinct r.uid, pl.ws, new.author_id,
         case when new.parent_id is null then 'comment' else 'reply' end,
         case when new.parent_id is null
              then who || ' commented on ' || case when new.image_id is null then 'the bento' else 'a tile' end || ' in ' || pl.title
              else who || ' replied in ' || pl.title end,
         pl.href || '?c=' || root
  from (
    select pl.owner as uid
    union select author_id from public.comments where id = root or parent_id = root
  ) r
  where r.uid is not null and r.uid <> new.author_id and exists (select 1 from public.members mm where mm.workspace_id = pl.ws and mm.user_id = r.uid);
  return new;
end $$;
drop trigger if exists notify_comment on public.comments;
create trigger notify_comment after insert on public.comments for each row execute function public.notify_comment();

create or replace function public.notify_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.moodboards;
begin
  select * into m from public.moodboards where id = new.moodboard_id;
  if m.created_by is null or m.created_by = new.user_id then return new; end if;
  insert into public.notifications (user_id, workspace_id, actor_id, kind, text, href)
  values (m.created_by, m.workspace_id, new.user_id, 'reaction', public.person_name(new.user_id) || ' reacted to ' || m.name,
          case when m.project_id is null then '/m/' || m.id else '/p/' || m.project_id end);
  return new;
end $$;
drop trigger if exists notify_reaction on public.reactions;
create trigger notify_reaction after insert on public.reactions for each row execute function public.notify_reaction();

create or replace function public.notify_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare pl record; actor uuid := auth.uid();
begin
  if not new.locked or old.locked then return new; end if;
  select * into pl from public.bento_place(new.id);
  insert into public.notifications (user_id, workspace_id, actor_id, kind, text, href)
  select m.user_id, pl.ws, actor, 'lock', coalesce(public.person_name(actor), 'An owner') || ' locked the direction for ' || pl.title, pl.href
  from public.members m where m.workspace_id = pl.ws and m.user_id is distinct from actor;
  return new;
end $$;
drop trigger if exists notify_lock on public.bentos;
create trigger notify_lock after update of locked on public.bentos for each row execute function public.notify_lock();

create or replace function public.notify_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare w public.workspaces;
begin
  select * into w from public.workspaces where id = new.workspace_id;
  if w.kind <> 'team' or new.user_id = w.owner_id then return new; end if;
  insert into public.notifications (user_id, workspace_id, actor_id, kind, text, href)
  select m.user_id, w.id, new.user_id, 'join', public.person_name(new.user_id) || ' joined ' || w.name, '/settings/members'
  from public.members m where m.workspace_id = w.id and m.user_id <> new.user_id;
  return new;
end $$;
drop trigger if exists notify_join on public.members;
create trigger notify_join after insert on public.members for each row execute function public.notify_join();

-- Live canvases: row changes reach other members' browsers (RLS still decides who sees what).
do $$ begin
  begin alter publication supabase_realtime add table public.bentos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.images; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.comments; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.reactions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
end $$;

-- Names for comment authors and reactors: only people who share a workspace with you.
create or replace function public.people_names(ids uuid[]) returns table (user_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select u.id, coalesce(nullif(trim(p.name), ''), initcap(replace(split_part(u.email, '@', 1), '.', ' ')))
  from auth.users u left join public.profiles p on p.user_id = u.id
  where u.id = any(ids)
    and (u.id = auth.uid() or exists (
      select 1 from public.members me join public.members them on them.workspace_id = me.workspace_id
      where me.user_id = auth.uid() and them.user_id = u.id))
$$;
revoke all on function public.people_names(uuid[]) from public, anon;
grant execute on function public.people_names(uuid[]) to authenticated;
