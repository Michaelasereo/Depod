-- AI agents, step 3 (64a Connected agents, 64e Approve an agent): Depod as the OAuth 2.1 server for its MCP.
-- Everything here is written by the server (service role). People see and disconnect their own connections.

-- Apps that ask to connect: registered on the fly (dynamic registration) or identified by a metadata URL (CIMD).
create table public.oauth_clients (
  client_id text primary key,
  kind text not null check (kind in ('registered', 'metadata_url')),
  name text not null,
  redirect_uris text[] not null,
  created_at timestamptz not null default now(),
  fetched_at timestamptz
);
alter table public.oauth_clients enable row level security;

-- One connection per person per app, made on "Allow access". Disconnect = revoked_at.
create table public.agent_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null references public.oauth_clients (client_id) on delete cascade,
  name text not null,
  host text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create unique index agent_connections_live on public.agent_connections (user_id, client_id) where revoked_at is null;
create index on public.agent_connections (user_id);
alter table public.agent_connections enable row level security;
create policy "people read their connections" on public.agent_connections for select to authenticated
  using (user_id = auth.uid());
create policy "people disconnect" on public.agent_connections for update to authenticated
  using (user_id = auth.uid() and revoked_at is null)
  with check (user_id = auth.uid());
revoke update on public.agent_connections from authenticated;
grant update (revoked_at) on public.agent_connections to authenticated;

-- Authorization codes: single use, ten minutes, PKCE (S256) required. Only hashes are stored.
create table public.oauth_codes (
  code_hash text primary key,
  connection_id uuid not null references public.agent_connections (id) on delete cascade,
  client_id text not null,
  redirect_uri text not null,
  code_challenge text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.oauth_codes enable row level security;

-- Access tokens (one hour) and refresh tokens (30 days, rotated on use). Only hashes are stored.
create table public.agent_tokens (
  token_hash text primary key,
  connection_id uuid not null references public.agent_connections (id) on delete cascade,
  kind text not null check (kind in ('access', 'refresh')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.agent_tokens (connection_id);
alter table public.agent_tokens enable row level security;
