# Mini Atoms

智能体驱动生成可交互网页应用的迷你 Atoms Demo。一句话描述需求 → 智能体规划并生成单文件 HTML 应用 → 右侧 iframe 实时预览 → 多轮迭代、版本回滚、公开链接分享。

## 实现思路与关键取舍

| 决策 | 选择 | 理由 / 放弃项 |
|---|---|---|
| 全栈框架 | Next.js 15 App Router + TypeScript | 单仓库，`git push` 即由 Vercel 产出公网链接 + GitHub 源码 |
| 生成物承载 | 多文件集合 `ArtifactFile[]`（`files jsonb`）→ 运行时内联拼接为单页 HTML 快照 → `iframe srcDoc` | **主动放弃 WebContainer / 浏览器内打包真实 Vite 工程**：无构建服务，浏览器内打包稳定性风险大；产物约束为浏览器可直接执行的多文件集合，四视图共享同一份 `files`，Preview 100% 可靠（见 [ADR-002](docs/adr-002-多文件产物与预览渲染方案.md)） |
| 智能体 | 服务端 Route Handler 调 OpenAI 兼容 LLM，SSE 流式 | Key 只在服务端；流式 `plan → delta → version → done` 还原 Atoms「Mike 规划 / Alex 构建 / Version 卡片」叙事 |
| 持久化 | Supabase Postgres；`DATA_BACKEND=demo` 时降级本地 JSON 文件 | 双后端同一接口：配好 Supabase 即真实云库；未配置时零依赖也能完整跑通，便于本地预览与评审 |
| 演示兜底 | `DEMO_MODE=1` 内置 6 类模板 + 关键词匹配 | 无 LLM Key 时依然产出高质量、可交互、localStorage 持久化的应用 |
| 安全 | iframe `sandbox="allow-scripts allow-forms allow-modals"`（不给 `allow-same-origin`）；拒绝外链脚本/样式；React 文本自动转义；Supabase 仅用 publishable/anon key，**已启用 RLS 并按最小必要原则配置策略** | 隔离生成物对父页面访问；不保管高危 secret key，权限边界显式声明在数据库策略中、可审计（见 [ADR-001](docs/adr-001-不使用-secret-key-改用-publishable-key-与-rls.md)） |
| 本地开发 | 宿主机 `pnpm dev`，不引入 Docker | DB 与 LLM 均外置云服务，本地仅一个 Next.js 进程，无需容器编排；HMR 与调试链路更顺 |

> **与参考平台的取舍**：Atoms 的产物是可构建的 Vite 工程，依赖云端沙箱执行 `vite build` 后预览（见其 Terminal 视图）。本项目无构建服务，故将产物约束为「浏览器可直接执行的多文件集合」：Code 视图展示完整源文件树，Preview 视图在运行时将 CSS/JS 内联、图片转为 data URL，拼接为单页 HTML 注入严格沙箱 iframe。此设计使六视图共享同一份 `files` 数据、Preview 100% 可靠，代价是不支持需要打包器的工程形态。详见 [ADR-002](docs/adr-002-多文件产物与预览渲染方案.md)。

## 完成度清单

- [x] 首页 Home：中央 Composer（Build / Plan 模式）+ 6 个快捷模板
- [x] 核心主流程：创建项目 → SSE 流式规划与生成 → 右侧 iframe 实时预览
- [x] 真实交互与持久化：生成物内置 localStorage 持久化，平台侧双后端持久化
- [x] 多轮迭代：携带当前 HTML 上下文，产出 v2/v3…
- [x] 延展 1：版本历史、查看与一键回滚
- [x] 延展 2：发布公开链接 `/gallery/[slug]` + Copy Link
- [x] 活动卡片（`Processed N steps` 可展开）+ Version 卡片（对齐参考平台）
- [x] 一键测试：核心单测 + 端到端脚本，输出 `logs/`
- [x] 多视图工作台（6 视图）：Preview / Overview / Code / Assets / Terminal / Planner，同源派生自 `files[]` 与 `activity_events`
- [x] 多文件产物模型：`artifact_versions.files`（jsonb）+ `bundleFiles()` 内联拼接，保留 `html` 运行时快照向后兼容
- [x] 项目管理工作台 `/my-projects`：卡片 `…` 菜单（Open in Browser / Remix / Copy Link / Publish·Unpublish / Delete）+ 星标收藏
- [ ] 未做（范围控制）：登录注册、队列重排、中断续跑、元素点选、Race Mode 双模型赛马、自定义域名、需打包器的工程形态

## 快速开始

```bash
cp .env.example .env.local      # 默认 DATA_BACKEND=demo, DEMO_MODE=1，零外部依赖即可跑
pnpm install                    # 在终端手动执行
pnpm dev                        # http://localhost:3000
```

切换真实服务：`.env.local` 中设 `DATA_BACKEND=supabase` 并填 `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY`（依次执行 `supabase/migrations/001_init.sql` 启用 RLS 策略与 `002_workspace_views.sql` 增加多文件/事件列，**不使用 secret key**）；设 `DEMO_MODE=0` 并填 `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`。

## 测试

```bash
bash scripts/test.sh            # 核心单测 + 脚本语法检查 +（有依赖时）typecheck
pnpm test:e2e                   # 端到端全流程（需先 pnpm dev）
bash scripts/test.sh --e2e      # 一键全部
```

所有输出写入 `logs/`：`test-<ts>.log`、`e2e-<ts>.log` / `.json`，便于排查。`e2e.mjs` 支持 `BASE_URL` 覆盖目标地址、`--keep` 保留测试数据。

## 目录结构

```
src/lib/core/       零第三方依赖纯逻辑（html / bundle / sse / slug / demo / planner / prompt / types）
src/lib/server/     数据层（demo / supabase 双后端）、LLM 流式客户端、Agent 编排
src/app/api/        projects / generate / rollback / publish / gallery
src/app/            Home、工作台、my-projects、公开画廊
src/components/     Sidebar / Composer / HomeCreate / WorkspaceClient / WorkspaceViews / ProjectsClient
scripts/            test.sh、e2e.mjs
.github/workflows/  keep-alive.yml（Supabase 免费版定时保活）
tests/              核心单测（node --experimental-strip-types --test）
supabase/migrations/ 001_init.sql、002_workspace_views.sql
logs/               测试日志输出（gitignore）
```

## 访问说明

若线上链接暂时打不开，请联系我重启服务即可。

## 继续投入的扩展优先级

1. **P0 稳定性**：LLM 输出截断/语法错误的自动修复重试、请求超时与 Stop 中断、错误日志面板。
2. **P1 体验**：多模型选择 + Race Mode 双模型赛马（致敬 Atoms）、预览元素点选改样式、队列编辑重排。
3. **P2 工程化**：接入登录并将 RLS 收敛为多用户隔离（当前 anon 公开策略，见 ADR-001）、对象存储承载图片、发布版本与环境分离、CI/CD 与 E2E 上云。
