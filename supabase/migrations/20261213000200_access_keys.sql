-- AI agents, step 2 (64b, 64c): access keys for tools that can't sign in.
-- Only a SHA-256 hash of each key is stored; the key itself is shown once.
create table public.access_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  hash text not null unique,
  last4 text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index on public.access_keys (user_id);

alter table public.access_keys enable row level security;
-- People see and revoke their own keys. Keys are created and checked by the server (service role).
create policy "people read their keys" on public.access_keys for select to authenticated
  using (user_id = auth.uid());
create policy "people revoke their keys" on public.access_keys for update to authenticated
  using (user_id = auth.uid() and revoked_at is null)
  with check (user_id = auth.uid());
revoke update on public.access_keys from authenticated;
grant update (revoked_at) on public.access_keys to authenticated;
