# ADR-003：Cloudflare Workers + OpenNext 线上部署适配

- **状态**：Accepted（2026-12-27）
- **适用范围**：`mini-atoms` 的线上部署目标、运行时兼容改造与配置
- **决策人**：项目所有者
- **关联**：[ADR-001](adr-001-不使用-secret-key-改用-publishable-key-与-rls.md)、[ADR-002](adr-002-多文件产物与预览渲染方案.md)

---

## 1. 背景

MVP 需要一个可公开访问的线上链接。原计划部署到 Vercel，现改为 Cloudflare 生态。Cloudflare 提供两条 Next.js 部署路径：

- **Cloudflare Pages + `@cloudflare/next-on-pages`**：Pages 已进入维护模式，仅修 bug；要求所有动态路由声明 `runtime = 'edge'`，Node API 能力受限。
- **Cloudflare Workers + `@opennextjs/cloudflare`**：Cloudflare 当前主推路径，单 Worker 承载全部服务端代码，配合 `nodejs_compat` 提供较宽的 Node API 兼容面，不要求逐路由声明 edge runtime。

代码审计结果（部署前）：

| 模块 | 运行时兼容性 | 结论 |
|---|---|---|
| `llm.ts`（SSE 调 LLM） | 纯 `fetch` / `TextDecoder` / `AbortController` | Web 标准，无需改 |
| `store-supabase.ts` | `@supabase/supabase-js` 已按需动态 import，走 fetch + PostgREST | 无需改 |
| `store-demo.ts` | `node:fs/promises` + `node:path` + `node:crypto` | `node:fs` 在 workerd 不可用，需隔离 |
| `store.ts` | 静态 import demo store，会把 `node:fs` 带进 bundle | 需改按需动态加载 |
| 4 个动态 `page.tsx` + 6 个 route handler | 服务端动态渲染 | OpenNext 下无需加 `runtime = 'edge'` |
| `next/image`、ISR、middleware | 项目未使用 | 避开了 OpenNext 主要限制区 |

## 2. 决策

**采用 Cloudflare Workers + `@opennextjs/cloudflare` 适配器部署；生产环境固定 `DATA_BACKEND=supabase`，把 `node:fs` 的 demo store 隔离为按需动态加载，不进入生产执行路径。**

| 维度 | 原方案（Vercel） | 本决策 |
|---|---|---|
| 部署目标 | Vercel | Cloudflare Workers（静态资源由 Workers Assets 托管） |
| 适配器 | 无需 | `@opennextjs/cloudflare` + `wrangler` |
| 服务端运行时 | Node | workerd + `nodejs_compat` |
| 数据后端 | Supabase（publishable key + RLS） | 不变，ADR-001 继续有效 |
| 本地 demo 模式 | `node:fs` 写 `demo-data/db.json` | 保留，仅本地 Node dev 使用 |

## 3. 理由（Why）

1. **Workers 是 Cloudflare 的长期方向**：Pages 维护模式，OpenNext 持续跟进 Next.js 版本；新项目直接上 Workers 避免二次迁移。
2. **代码侵入最小**：OpenNext 不要求给 4 个页面 + 6 个 route handler 逐个加 edge runtime 声明，无需改动页面与 API 逻辑。
3. **适配点收敛到一处**：全项目唯一不兼容的是 demo store 的 `node:fs`。生产用 Supabase（fetch 实现），把 demo store 改为按需动态 import 即可把它挡在执行路径之外；`node:crypto` 换成 Web 标准 `crypto.randomUUID()`，行为不变。
4. **既有验证链路可复用**：`scripts/e2e.mjs` 已支持 `BASE_URL` 环境变量，线上部署后指向 `*.workers.dev` 域名即可跑完全流程，无需新写测试。

## 4. 备选方案与否决理由

| 备选 | 否决理由 |
|---|---|
| Pages + `@cloudflare/next-on-pages` | 维护模式；需给 10 个动态路由加 `runtime = 'edge'`；Node API 能力更窄，未来扩展受限 |
| 改造 demo store 用 KV/R2 持久化 | 生产根本不走 demo 分支，属于对非生产路径的过度投入；本地 dev 用 fs 更直接 |
| 保持 Vercel | 用户已决定改用 Cloudflare |

## 5. 代码与配置清单

### 5.1 代码适配

- `src/lib/server/store-demo.ts`：`node:crypto.randomUUID` → Web 标准 `crypto.randomUUID()`。
- `src/lib/server/store.ts`：`createDemoStore` 改为动态 `await import('./store-demo.ts')`，仅在非 `DATA_BACKEND=supabase` 时加载；`node:fs` 因此不进入生产执行路径。
- `tests/store-agent.test.ts`：新增 `getStore` 分支选择测试（demo 分支返回完整方法集）。

### 5.2 配置文件

- `wrangler.jsonc`：`main = ".open-next/worker.js"`、`compatibility_date = "2026-12-01"`（近期日期，避开旧版 compat 行为与 WARN）、`assets.directory = ".open-next/assets"`、`compatibility_flags = ["nodejs_compat", "global_fetch_strictly_public"]`（后者放行 worker 内 fetch 外网 LLM/Supabase）、`WORKER_SELF_REFERENCE` 服务绑定、`vars` 明文配置。
- `open-next.config.ts`：`defineCloudflareConfig()` 默认配置（全站 `force-dynamic`，无 ISR 依赖）。
- `public/_headers`：`/_next/static/*` 长期不可变缓存。
- `package.json`：新增 devDependencies `@opennextjs/cloudflare`、`wrangler`；新增脚本 `preview:cf`、`deploy:cf`、`upload:cf`、`cf-typegen`。
- `.gitignore`：忽略 `.open-next/`、`.wrangler/`、`cloudflare-env.d.ts`、`.dev.vars`。
- `tsconfig.json`：排除 `open-next.config.ts`（适配器工具配置，由 OpenNext CLI 校验，不纳入应用 typecheck）。
- `.nvmrc` = `24`、`package.json` `engines.node` = `>=22.19.0`：wrangler 4.177 → `undici@8.13.1` 要求 Node `>=22.19.0`（用到 `zlib.createZstdDecompress`，v22.14.0 缺失会崩）。
- `pnpm-workspace.yaml`：`verifyDepsBeforeRun: false` + `minimumReleaseAge: 0`。pnpm 12 默认开启供应链冷却期（24h），lockfile 中当天发布的传递依赖会卡死本地与 CI 安装；lockfile 已固定且通过完整性校验，故放宽。
- `next.config.ts` 未引入 `initOpenNextCloudflareForDev()`：本项目不使用 KV/R2/D1 等 bindings，无需该本地集成，保持零侵入。

### 5.3 环境变量（Workers dashboard / `wrangler secret put`）

| 变量 | 类型 | 说明 |
|---|---|---|
| `DATA_BACKEND` | `wrangler.jsonc` vars = `supabase` | **关键**，绕开 demo store 的 `node:fs` |
| `DEMO_MODE` | `wrangler.jsonc` vars = `0` | 启用真实 LLM |
| `SUPABASE_URL` | 明文（dashboard Variables） | 沿用 ADR-001；用非 `NEXT_PUBLIC_` 名称，避免 Next.js 构建期内联导致运行时注入失效 |
| `SUPABASE_PUBLISHABLE_KEY` | 明文 | publishable key，权限由 RLS 约束；`store-supabase.ts` 已支持该名称 |
| `LLM_BASE_URL` / `LLM_MODEL` | 明文 | 沿用现有值（`https://api.agnes-ai.cn/v1` / `agnes-2.5-flash`）；不配时的代码默认指向 open.bigmodel.cn，须显式设 |
| `LLM_MAX_TOKENS` | 明文（可选，默认 `8192`） | P0 治本：显式传给 LLM，避免多文件输出在默认上限处截断 |
| `LLM_API_KEY` | **Secret** | `wrangler secret put LLM_API_KEY`，不进配置文件与仓库 |

**本地与线上的变量来源**：本地 `wrangler dev` / `preview:cf`（wrangler 4）会自动加载 `.env.local`，与 Next.js dev 共用同一份密钥，因此本地预览可直接跑通真实 LLM 与 Supabase；`.dev.vars`（已 gitignore）优先级更高，用于本地覆盖。部署到线上 Workers 后不会读仓库内任何 `.env*`，必须在 dashboard 按上表配齐明文变量与 secret，否则 `DATA_BACKEND=supabase` 会因缺 `SUPABASE_URL` 报错。

## 6. 部署步骤

1. 在用户终端安装依赖：`pnpm install`（package.json 已声明 `@opennextjs/cloudflare ^1.21.2`、`wrangler ^4.177.0`；本环境 pnpm install 受限，须用户手动执行）。
2. 本地冒烟：`pnpm preview:cf`（`opennextjs-cloudflare build && opennextjs-cloudflare preview`），验证首页、工作台、SSE 生成。
3. 推送 GitHub 仓库，在 Cloudflare Workers 控制台连接仓库走 Workers Builds 自动构建；或本地 `pnpm deploy:cf` 直接部署。
4. 配置上表中的环境变量，`LLM_API_KEY` 以 secret 写入。
5. 线上验证：`BASE_URL=https://<project>.<subdomain>.workers.dev pnpm test:e2e`。

## 7. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| Workers 免费版 CPU 10ms/请求上限 | 等待 LLM 的挂钟时间不计 CPU，但 SSE 逐 chunk `JSON.parse` 的累计 CPU 可能贴线 | 实测；若触发则升级 Workers Paid（30s CPU） |
| `node:fs` 在 workerd 不可用 | 仅影响 demo store 分支 | 生产固定 `DATA_BACKEND=supabase`，demo store 动态加载不触达；本地 demo 仍走 Node dev |
| OpenNext 与 Next.js 版本兼容 | 升级 Next 时需同步适配版本 | 锁定 `@opennextjs/cloudflare` 与 `next` 组合，升级前跑本地 build 冒烟 |

## 8. 验证口径

- 环境：Node 24（`.nvmrc`）、pnpm 12；`pnpm-workspace.yaml` 已关闭前置安装检查与冷却期拦截。
- 单测 23/23 通过 + `typecheck` 通过（本环境 CLI 的 fs 代理不支持 `next build`，需用户终端执行）；
- 用户终端 `pnpm install` 后：`pnpm preview:cf` 本地 Workers 运行时冒烟通过；
- 线上 E2E 9/9 通过（`BASE_URL` 指向 Workers 域名）。
