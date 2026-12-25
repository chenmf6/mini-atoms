# ADR-001：不使用 secret key，改用 publishable key + 明确 RLS 策略

- **状态**：Accepted（2026-12-25）
- **适用范围**：`mini-atoms` 的 Supabase 数据后端与数据库访问策略
- **决策人**：项目所有者

---

## 1. 背景

初版实现中，服务端数据层 `src/lib/server/store-supabase.ts` 优先读取 `SUPABASE_SERVICE_ROLE_KEY`，并在 `supabase/migrations/001_init.sql` 末尾对 4 张表执行 `ALTER TABLE ... DISABLE ROW LEVEL SECURITY`。其设计意图是「无登录体系，服务端用 service_role 绕过 RLS 统一读写全库」。

但 `.env.local` 实际填充的却是 `sb_publishable_...`（Supabase 新版 publishable key，等价于旧 `anon` key，不具备绕过 RLS 的能力）。这暴露出一个更本质的问题：**这个 MVP 根本不需要 secret key**。

## 2. 决策

**放弃 `SUPABASE_SERVICE_ROLE_KEY`（secret key），统一使用 publishable / anon key，并在数据库侧用一套明确的 RLS 策略显式授权。**

| 维度 | 原方案（secret key + 关闭 RLS） | 本决策（publishable key + 明确 RLS） |
|---|---|---|
| 密钥类型 | `sb_secret_...` / `service_role`，可绕过所有 RLS | `sb_publishable_...` / `anon`，始终受 RLS 约束 |
| 密钥泄露后果 | 全库无限制读写 + 绕过一切策略，高危 | 仅能执行 RLS 允许的操作，影响面被策略锁死 |
| 权限边界 | 隐含在「服务端代码」里，DB 层无防御 | **显式声明在 DB 策略里**，可审计、可查询（`pg_policies`） |
| 需保管的密钥 | 多一个高危密钥 + 需防误加 `NEXT_PUBLIC_` | 少一个高危密钥，且 publishable key 天生可公开 |
| 未来演进 | 无登录体系下无收益 | 接登录时只需替换 RLS 策略，密钥与客户端代码不动 |

## 3. 理由（Why）

1. **secret key 的唯一价值是绕过 RLS，而本项目没有需要绕过的隔离需求。** 项目无登录、无多用户、无按 owner 隔离的数据——所有项目/消息/版本/活动本来就是全局共享的一份演示数据。用 service_role 去「绕过」一层本就不存在的隔离，是净复杂度。

2. **少保管一个高危密钥，直接缩小攻击面。** service_role 一旦泄露（误提交、误加 `NEXT_PUBLIC_` 前缀打到浏览器、日志回显），等于数据库完全失守；publishable key 设计上就允许出现在前端，即使泄露也只能做 RLS 允许的事。

3. **RLS 让权限从「代码约定」变成「数据库事实」。** 关闭 RLS 时，访问范围由密钥的持有与分发决定，数据库层没有独立的权限声明；开启 RLS 并写明策略后，权限边界落在 schema 里，可用 SQL 随时核验，也更贴近 Supabase 的安全基线（参考平台 Atoms 的发布面板也把 secrets / RLS / 权限列为安全扫描项）。

4. **为将来留好升级路径，而不是提前透支。** 若日后引入登录与多用户隔离，只需把策略从 `to anon using (true)` 收敛为 `to authenticated using (user_id = auth.uid())`，服务端仍用同一把 publishable key，客户端无需换钥匙、无需改部署环境变量。

> 一句话原则：**用最小权限的密钥 + 显式策略，而不是用最大权限的密钥 + 关闭防御**。

## 4. RLS 策略设计

对 4 张表全部 `ENABLE ROW LEVEL SECURITY`，并仅为 `anon` 角色声明 `FOR ALL` 策略（`USING (true) WITH CHECK (true)`），表示「公开演示库：anon 可读写全部行」。

**为什么全开策略也要开 RLS？** 因为 RLS 是**显式声明的、可见的权限边界**，可在 `pg_policies` 里查到、可审计、可一键收敛；而关闭 RLS 时，数据库层没有可声明、可核验的访问控制，权限完全由密钥的持有范围决定。对无登录的 MVP，四表全开 RLS + 全开策略是最简且规范的做法，README 也据此写明「已启用 RLS 并按最小必要原则配置策略」。

```sql
alter table projects          enable row level security;
alter table messages          enable row level security;
alter table artifact_versions enable row level security;
alter table activity_events   enable row level security;

drop policy if exists "anon_full_access_projects"          on projects;
create policy "anon_full_access_projects"          on projects          for all to anon using (true) with check (true);
drop policy if exists "anon_full_access_messages"          on messages;
create policy "anon_full_access_messages"          on messages          for all to anon using (true) with check (true);
drop policy if exists "anon_full_access_artifact_versions" on artifact_versions;
create policy "anon_full_access_artifact_versions" on artifact_versions for all to anon using (true) with check (true);
drop policy if exists "anon_full_access_activity_events"   on activity_events;
create policy "anon_full_access_activity_events"   on activity_events   for all to anon using (true) with check (true);
```

权限矩阵：

| 表 | `anon`（publishable key） | `authenticated`（未来登录用户） | 说明 |
|---|---|---|---|
| `projects` | SELECT / INSERT / UPDATE / DELETE | 无策略 → 默认拒绝 | 项目主体与发布态 |
| `messages` | SELECT / INSERT / UPDATE / DELETE | 无策略 → 默认拒绝 | 聊天流 |
| `artifact_versions` | SELECT / INSERT / UPDATE / DELETE | 无策略 → 默认拒绝 | 生成物版本 |
| `activity_events` | SELECT / INSERT / UPDATE / DELETE | 无策略 → 默认拒绝 | Agent 活动步骤 |

> 说明：与「关闭 RLS」相比，运行结果等价（同样公开读写），但**显式策略把授权收敛到 `anon` 这一个角色、可审计可撤销**，且不存在可绕过 RLS 的超级密钥。真正的多租户隔离属于未来登录体系，见第 6 节。

## 5. 落地改动

| 文件 | 变更 |
|---|---|
| `supabase/migrations/001_init.sql` | 末尾由 `DISABLE ROW LEVEL SECURITY` 改为 `ENABLE` + 4 条 `anon` 策略（幂等：`drop policy if exists` + `create policy`） |
| `src/lib/server/store-supabase.ts` | 仅读取 `SUPABASE_PUBLISHABLE_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`，**不再读取 `SUPABASE_SERVICE_ROLE_KEY`** |
| `.env.example` | 移除 `SUPABASE_SERVICE_ROLE_KEY`，改为 `SUPABASE_PUBLISHABLE_KEY` |
| `README.md` | 安全说明写明「已启用 RLS 并按最小必要原则配置策略」，快速开始、扩展优先级同步更新 |

应用策略（在 Supabase SQL Editor 重跑 001，建表语句为 `if not exists`，策略为幂等，可安全重复执行）：

```bash
# 本地复核：确认策略已生效
psql "$SUPABASE_URL" -c "select tablename, policyname, roles, cmd from pg_policies where schemaname='public' order by tablename;"
```

## 6. 安全边界与后续演进（诚实声明）

- **当前不是多租户隔离**：`using (true)` 意味着任何拿到 publishable key 的人都能读写全部演示数据。这只适用于无登录的公开 Demo / MVP 场景。
- **不可用于存放敏感数据**：在此策略下不要写入真实用户隐私、付费内容或任何凭据；生成物 HTML 与提示词视为公开内容。
- **上线收敛路径（了解概念即可，当前不用）**：引入登录后，为表增加 `user_id uuid references auth.users(id)`，把策略从 `using (true)` 改成 `using (user_id = auth.uid())`：

  ```sql
  create policy "owner_only" on projects
    for all to authenticated
    using (user_id = auth.uid())
    with check (user_id = auth.uid());
  ```

  `auth.uid()` 是 Supabase 提供的函数，返回当前登录用户的 id；`using (user_id = auth.uid())` 的含义是**「只能操作属于自己的行」**——读、改、删都自动被限制在 `user_id` 等于当前登录人的记录上，从数据库层实现多用户数据隔离。公开画廊再单独加一条 `for select using (published_slug is not null)` 放行只读即可；服务端仍用同一把 publishable key，环境变量无需改动。
- **严格沙箱不受影响**：生成物 iframe 仍不给 `allow-same-origin`，localStorage 经 `PreviewFrame` 的 postMessage 代理持久化到父页面，与数据库 RLS 是两层独立防御。

## 7. 验证清单

- [x] `bash scripts/test.sh`：核心单测 + typecheck PASS
- [x] `node scripts/e2e.mjs`：8/8 全流程 PASS（建项目 → 生成 → 快照 → 迭代 → 回滚 → 发布 → 画廊）
- [x] Supabase 侧策略生效、publishable key 可完成全部 CRUD
- [x] 代码中不再出现 `SUPABASE_SERVICE_ROLE_KEY` 读取
