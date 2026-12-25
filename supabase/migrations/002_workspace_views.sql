-- 多视图工作台增量迁移（在 Supabase SQL Editor 执行）
-- 全部 if not exists，幂等可重复执行；RLS 策略沿用 001_init.sql。

-- 产物源文件集合与 Overview 技术栈标签（可空，兼容 001 生成的旧版本）
alter table artifact_versions
  add column if not exists files jsonb,
  add column if not exists tech_stack jsonb;

-- 复用 activity_events 承载 Planner / Terminal 事件，不新建 agent_events 表
alter table activity_events
  add column if not exists type text not null default 'action'
    check (type in ('message', 'plan', 'command', 'file_write', 'done', 'action')),
  add column if not exists status text
    check (status in ('pending', 'running', 'done'));

create index if not exists activity_events_project_type_idx
  on activity_events (message_id, type, step);
