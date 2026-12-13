-- AI agents (64a–64e). Step 1: what each person makes available to AI, and the style brief agents read.

-- ───────────────────────── Available to AI ─────────────────────────
-- One row per person per moodboard or project they turned on. Each person controls their own agents.
create table public.ai_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  moodboard_id uuid references public.moodboards (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((moodboard_id is null) <> (project_id is null))
);
create unique index ai_sources_board on public.ai_sources (user_id, moodboard_id) where moodboard_id is not null;
create unique index ai_sources_project on public.ai_sources (user_id, project_id) where project_id is not null;
create index on public.ai_sources (user_id);

alter table public.ai_sources enable row level security;
create policy "people read their ai sources" on public.ai_sources for select to authenticated
  using (user_id = auth.uid());
-- You can only turn on something you can see, in its own workspace.
create policy "people add their ai sources" on public.ai_sources for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_member(workspace_id)
    and coalesce(public.moodboard_ws(moodboard_id), public.project_ws(project_id)) = workspace_id
  );
create policy "people remove their ai sources" on public.ai_sources for delete to authenticated
  using (user_id = auth.uid());

-- ───────────────────────── Style briefs ─────────────────────────
-- One brief per moodboard or project, shared by everyone who turns it on.
-- Written by the server (service role). Editors may change the text and palette; then edited = true and Depod stops rewriting it.
create table public.style_briefs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  moodboard_id uuid unique references public.moodboards (id) on delete cascade,
  project_id uuid unique references public.projects (id) on delete cascade,
  status text not null default 'writing' check (status in ('writing', 'ready', 'failed')),
  brief text not null default '',
  palette text[] not null default '{}',
  edited boolean not null default false,
  -- Which images the brief was written from, so a change can trigger a rewrite.
  source_key text not null default '',
  image_count int not null default 0,
  written_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((moodboard_id is null) <> (project_id is null))
);

alter table public.style_briefs enable row level security;
create policy "members read style briefs" on public.style_briefs for select to authenticated
  using (public.is_member(workspace_id));
create policy "editors edit style briefs" on public.style_briefs for update to authenticated
  using (public.can_edit(workspace_id))
  with check (public.can_edit(workspace_id));
