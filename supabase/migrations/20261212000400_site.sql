-- M4 Enterprise enquiries. Written by the server only; nobody reads them through the API.
create table if not exists public.enterprise_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text not null,
  size text,
  note text,
  created_at timestamptz not null default now()
);
alter table public.enterprise_leads enable row level security;
