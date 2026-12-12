-- Phase 6: billing state (Paystack), read-only rules, invoices; and the workspace logo grant 5a needed.

grant update (logo_path) on public.workspaces to authenticated;

alter table public.workspaces
  add column if not exists billing_status text not null default 'none'
    check (billing_status in ('none', 'active', 'past_due', 'read_only')),
  add column if not exists billing_interval text check (billing_interval in ('month', 'year')),
  add column if not exists renews_at timestamptz,
  add column if not exists grace_until timestamptz,
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists billing_email text,
  add column if not exists paystack_customer text,
  add column if not exists paystack_authorization text,
  add column if not exists card_brand text,
  add column if not exists card_last4 text,
  add column if not exists card_exp text;

-- 53: after a downgrade, moodboards past the Free limit stay readable but can't change.
alter table public.moodboards add column if not exists read_only boolean not null default false;

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  amount_cents int not null,
  currency text not null default 'USD',
  status text not null check (status in ('paid', 'failed', 'refunded')),
  description text not null,
  reference text unique,
  created_at timestamptz not null default now()
);
alter table public.invoices enable row level security;
create policy "owners read invoices" on public.invoices for select to authenticated using (public.is_owner(workspace_id));

-- Editing needs a workspace in good standing (52b) and, for moodboard content, a moodboard that isn't read-only (53).
create or replace function public.can_edit(ws uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.role_in(ws) in ('owner', 'editor'), false)
     and coalesce((select billing_status <> 'read_only' from public.workspaces where id = ws), true)
$$;

create or replace function public.guard_read_only_board() returns trigger
language plpgsql security definer set search_path = public as $$
declare mb uuid;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  mb := case tg_table_name
          when 'images' then coalesce(new.moodboard_id, old.moodboard_id)
          when 'bentos' then coalesce(new.moodboard_id, old.moodboard_id)
          else null end;
  if mb is not null and exists (select 1 from public.moodboards where id = mb and read_only) then
    raise exception 'read_only' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists guard_read_only on public.images;
-- Deletes stay allowed so a read-only moodboard can still be deleted (its images cascade).
create trigger guard_read_only before insert or update on public.images for each row execute function public.guard_read_only_board();
drop trigger if exists guard_read_only on public.bentos;
create trigger guard_read_only before update on public.bentos for each row execute function public.guard_read_only_board();

-- Profiles: the daily summary switch, theme and avatar are the user's own.
grant update (name, avatar, theme, daily_summary) on public.profiles to authenticated;

-- Only billing on the server sets read_only.
create or replace function public.guard_board_read_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.read_only is distinct from old.read_only then
    raise exception 'read_only is set by billing' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_board_read_only on public.moodboards;
create trigger guard_board_read_only before update on public.moodboards for each row execute function public.guard_board_read_only();

-- 53: which moodboards stay editable when the plan ends (chosen when moving to Free).
alter table public.workspaces add column if not exists keep_on_free uuid[];
