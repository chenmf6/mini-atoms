-- 迷你 Atoms 初始表结构（在 Supabase SQL Editor 执行）
create extension if not exists "pgcrypto";

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  prompt text not null,
  published_slug text unique,
  published_version_id uuid,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  stage text,
  created_at timestamptz not null default now()
);
create index if not exists messages_project_id_idx on messages(project_id, created_at);

create table if not exists artifact_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  version_no integer not null,
  title text not null,
  html text not null,
  prompt text not null,
  created_at timestamptz not null default now(),
  unique (project_id, version_no)
);
create index if not exists artifact_versions_project_id_idx on artifact_versions(project_id, version_no desc);

create table if not exists activity_events (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  step integer not null,
  label text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists activity_events_message_id_idx on activity_events(message_id, step);

-- ADR-001：不使用 secret key，统一用 publishable/anon key + 明确 RLS 策略。
-- 本 Demo 无登录、无多用户数据隔离，显式授权 anon 读写全部行；
-- 未来接入登录后可收敛为 `to authenticated using (owner_id = auth.uid())`。
alter table projects enable row level security;
alter table messages enable row level security;
alter table artifact_versions enable row level security;
alter table activity_events enable row level security;

drop policy if exists "anon_full_access_projects" on projects;
create policy "anon_full_access_projects" on projects
  for all to anon using (true) with check (true);

drop policy if exists "anon_full_access_messages" on messages;
create policy "anon_full_access_messages" on messages
  for all to anon using (true) with check (true);

drop policy if exists "anon_full_access_artifact_versions" on artifact_versions;
create policy "anon_full_access_artifact_versions" on artifact_versions
  for all to anon using (true) with check (true);

drop policy if exists "anon_full_access_activity_events" on activity_events;
create policy "anon_full_access_activity_events" on activity_events
  for all to anon using (true) with check (true);
