#!/usr/bin/env node
/**
 * 端到端测试：走完「建项目 → 流式生成 → 迭代 → 回滚 → 发布 → 公开访问」全流程。
 * 用法：node scripts/e2e.mjs   （可设 BASE_URL=http://localhost:3000）
 * 输出：logs/e2e-<timestamp>.log 与 .json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LOGS = path.join(ROOT, 'logs');
mkdirSync(LOGS, { recursive: true });
const TS = new Date().toISOString().replace(/[:.]/g, '-');
const LOG_FILE = path.join(LOGS, `e2e-${TS}.log`);
const JSON_FILE = path.join(LOGS, `e2e-${TS}.json`);
const lines = [];
const results = [];

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  lines.push(line);
  console.log(line);
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function step(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - started, detail });
    log(`PASS  ${name}${detail ? ' — ' + detail : ''}`);
  } catch (err) {
    results.push({ name, ok: false, ms: Date.now() - started, error: err.message });
    log(`FAIL  ${name} — ${err.message}`);
    throw err;
  }
}
async function getJson(pathname, init) {
  const res = await fetch(BASE + pathname, init);
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  return { res, json, text };
}
async function consumeSSE(pathname, body) {
  const res = await fetch(BASE + pathname, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert(res.ok && res.body, `SSE 请求失败 HTTP ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const events = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const frames = buf.split(/\n\n+/);
    buf = frames.pop() ?? '';
    for (const frame of frames) {
      let event = '', data = '';
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (event) { try { events.push({ event, data: JSON.parse(data) }); } catch { events.push({ event, data }); } }
    }
  }
  return events;
}

let projectId = null;
const keep = process.argv.includes('--keep');

try {
  log(`E2E start → ${BASE}`);

  await step('1. 首页可访问', async () => {
    const { res, text } = await getJson('/');
    assert(res.status === 200, `HTTP ${res.status}`);
    assert(text.includes('Ideas in. Products out.'), '首页缺少标题');
    return 'HTTP 200';
  });

  await step('2. 创建项目', async () => {
    const { res, json } = await getJson('/api/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '做一个待办任务清单' }),
    });
    assert(res.status === 201, `HTTP ${res.status}: ${JSON.stringify(json)}`);
    projectId = json.project.id;
    assert(projectId, '缺少 project.id');
    return projectId;
  });

  let v1Id, v1Html;
  await step('3. SSE 首次生成（plan/delta/version/done）', async () => {
    const events = await consumeSSE('/api/generate', { projectId, prompt: '做一个待办任务清单', mode: 'build' });
    const names = events.map((e) => e.event);
    assert(names.filter((n) => n === 'plan').length >= 3, '缺少规划步骤');
    assert(names.includes('delta'), '缺少流式分片');
    assert(names.includes('version'), '缺少版本事件');
    assert(names.at(-1) === 'done', '未以 done 结束');
    assert(!names.includes('error'), '出现 error 事件');
    const ver = events.find((e) => e.event === 'version').data;
    assert(ver.versionNo === 1, `versionNo=${ver.versionNo}`);
    assert(ver.html.includes('localStorage'), '生成物缺少持久化');
    assert(Array.isArray(ver.files) && ver.files.length >= 3, '缺少多文件产物 files');
    assert(ver.files.some((f) => f.path === 'index.html'), 'files 缺少 index.html');
    assert(Array.isArray(ver.techStack) && ver.techStack.includes('HTML'), '缺少技术栈标签');
    v1Id = ver.versionId;
    v1Html = ver.html;
    return `v1 ${ver.title}, ${ver.html.length} bytes`;
  });

  await step('4. 快照恢复（消息/版本/活动）', async () => {
    const { res, json } = await getJson(`/api/projects/${projectId}`);
    assert(res.status === 200, `HTTP ${res.status}`);
    assert(json.versions.length === 1, '版本数不为 1');
    assert(json.messages.length >= 2, '消息数不足');
    assert(json.activities.length >= 4, '活动步骤不足');
    assert(json.versions[0].files && json.versions[0].files.length >= 3, '快照中缺少 files');
    assert(json.activities.some((a) => a.type === 'plan'), '缺少 plan 事件');
    assert(json.activities.some((a) => a.type === 'file_write'), '缺少 file_write 事件');
    return `${json.messages.length} messages, ${json.activities.length} activities`;
  });

  await step('5. 多轮迭代生成 v2', async () => {
    const events = await consumeSSE('/api/generate', { projectId, prompt: '把主题改成绿色', mode: 'build' });
    const ver = events.find((e) => e.event === 'version')?.data;
    assert(ver && ver.versionNo === 2, '未产出 v2');
    return `v2 ${ver.title}`;
  });

  await step('6. 回滚到 v1', async () => {
    const { res, json } = await getJson(`/api/projects/${projectId}/rollback`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ versionId: v1Id }),
    });
    assert(res.ok && json.ok, '回滚失败');
    const snap = await getJson(`/api/projects/${projectId}`);
    assert(snap.json.project.current_version_id === v1Id, 'current_version_id 未更新');
    return `current=v1`;
  });

  let slug;
  await step('7. 发布并生成公开链接', async () => {
    const { res, json } = await getJson(`/api/projects/${projectId}/publish`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    assert(res.ok && json.slug, '发布失败');
    slug = json.slug;
    assert(json.project.published_version_id === v1Id, '发布版本不是当前 v1');
    return `/gallery/${slug}`;
  });

  await step('8. 公开画廊 API 与页面可访问', async () => {
    const api = await getJson(`/api/gallery/${slug}`);
    assert(api.res.status === 200, `API HTTP ${api.res.status}`);
    assert(api.json.html === v1Html, '公开内容与目标版本不一致');
    const page = await getJson(`/gallery/${slug}`);
    assert(page.res.status === 200, `页面 HTTP ${page.res.status}`);
    assert(page.text.includes('<iframe'), '画廊页缺少 iframe 预览');
    return 'API + Page OK';
  });

  await step('9. 取消发布后公开链接失效', async () => {
    const { res, json } = await getJson(`/api/projects/${projectId}/publish`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unpublish: true }),
    });
    assert(res.ok && json.slug === null, '取消发布失败');
    const api = await getJson(`/api/gallery/${slug}`);
    assert(api.res.status === 404, `取消发布后画廊仍可访问 HTTP ${api.res.status}`);
    const snap = await getJson(`/api/projects/${projectId}`);
    assert(snap.json.project.published_slug === null, 'published_slug 未清空');
    return 'unpublished';
  });

  log('E2E ALL PASS');
} catch (err) {
  log(`E2E ABORTED: ${err.message}`);
  log('排查建议：确认已执行 pnpm install && pnpm dev，且 DATA_BACKEND=demo / DEMO_MODE=1');
  process.exitCode = 1;
} finally {
  if (projectId && !keep) {
    try { await fetch(`${BASE}/api/projects/${projectId}`, { method: 'DELETE' }); } catch {}
  }
  writeFileSync(LOG_FILE, lines.join('\n') + '\n', 'utf8');
  writeFileSync(JSON_FILE, JSON.stringify({ base: BASE, ts: TS, results }, null, 2), 'utf8');
  log(`logs: ${LOG_FILE}`);
}
