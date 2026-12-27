import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDemoStore } from '../src/lib/server/store-demo.ts';
import { getStore } from '../src/lib/server/store.ts';
import { runGenerate } from '../src/lib/server/agent.ts';
import { validateArtifact } from '../src/lib/core/html.ts';

let tmp: string;
let cwd: string;

test.before(async () => {
  cwd = process.cwd();
  tmp = await mkdtemp(path.join(os.tmpdir(), 'mini-atoms-test-'));
  process.chdir(tmp);
  process.env.DEMO_MODE = '1';
});

test.after(async () => {
  process.chdir(cwd);
  await rm(tmp, { recursive: true, force: true });
});

test('demo store: 完整 CRUD 与发布链路', async () => {
  const store = createDemoStore();
  const p = await store.createProject('测试应用', '做一个待办清单');
  assert.ok(p.id);
  assert.equal((await store.getProject(p.id))?.title, '测试应用');
  assert.equal((await store.listProjects()).length, 1);

  const msg = await store.addMessage(p.id, 'user', '做一个待办清单');
  await store.addActivity(msg.id, 1, 'Mike 拆解需求', 'brief');
  const v1 = await store.addVersion(p.id, 'Version 1: test', '<!DOCTYPE html><html><body><div>hello world</div></body></html>', '做应用');
  const v2 = await store.addVersion(p.id, 'Version 2: test', '<!DOCTYPE html><html><body><div>hello v2</div></body></html>', '改一下');
  assert.equal(v1.version_no, 1);
  assert.equal(v2.version_no, 2);
  assert.equal((await store.listVersions(p.id)).length, 2);

  await store.setCurrentVersion(p.id, v1.id);
  await store.publish(p.id, 'test-todo-app', v1.id);
  const pub = await store.getPublishedBySlug('test-todo-app');
  assert.equal(pub?.version.id, v1.id);

  await store.unpublish(p.id);
  assert.equal(await store.getPublishedBySlug('test-todo-app'), null);
  assert.equal((await store.getProject(p.id))?.published_slug, null);
  await store.publish(p.id, 'test-todo-app', v1.id);

  const snap = await store.getSnapshot(p.id);
  assert.equal(snap?.activities.length, 1);
  assert.equal(snap?.project.current_version_id, v1.id);

  await store.deleteProject(p.id);
  assert.equal(await store.getProject(p.id), null);
});

test('runGenerate: 首次生成与多轮迭代产出合法版本', async () => {
  const store = createDemoStore();
  const p = await store.createProject('任务清单', '做一个待办任务清单');
  const events1 = [];
  for await (const e of runGenerate({ store, projectId: p.id, prompt: '做一个待办任务清单', mode: 'build' })) events1.push(e);
  assert.equal(events1.filter((e) => e.event === 'plan').length, 4);
  assert.ok(events1.some((e) => e.event === 'delta'));
  assert.equal(events1.filter((e) => e.event === 'error').length, 0);
  const ver1 = events1.find((e) => e.event === 'version')!.data as any;
  assert.equal(ver1.versionNo, 1);
  assert.equal(validateArtifact(ver1.html).ok, true);
  assert.match(ver1.html, /localStorage/);
  assert.equal(ver1.files.length, 5, '应产出 5 个源文件');
  assert.deepEqual(ver1.files.map((f: any) => f.path), ['index.html', 'styles/main.css', 'js/app.js', 'assets/logo.svg', 'README.md']);
  assert.ok(ver1.techStack.includes('HTML') && ver1.techStack.includes('CSS'));
  const snap1 = await store.getSnapshot(p.id);
  assert.ok(snap1!.activities.some((a) => a.type === 'plan'));
  assert.ok(snap1!.activities.some((a) => a.type === 'file_write'));
  assert.ok(snap1!.activities.some((a) => a.type === 'command'));

  const events2 = [];
  for await (const e of runGenerate({ store, projectId: p.id, prompt: '把主题改成绿色', mode: 'build' })) events2.push(e);
  assert.equal(events2.filter((e) => e.event === 'plan').length, 3);
  const ver2 = events2.find((e) => e.event === 'version')!.data as any;
  assert.equal(ver2.versionNo, 2);
  assert.equal((await store.listVersions(p.id)).length, 2);
});

test('runGenerate: plan 模式只输出规划不产生版本', async () => {
  const store = createDemoStore();
  const p = await store.createProject('计划项目', '做一个记账本');
  const events = [];
  for await (const e of runGenerate({ store, projectId: p.id, prompt: '做一个记账本', mode: 'plan' })) events.push(e);
  assert.equal(events.filter((e) => e.event === 'plan').length, 4);
  assert.equal(events.filter((e) => e.event === 'version').length, 0);
  assert.equal(events.at(-1)?.event, 'done');
  assert.equal((await store.listVersions(p.id)).length, 0);
});

test('getStore: 按 DATA_BACKEND 选择后端（demo 动态加载 / supabase 不触发 demo 分支）', async () => {
  const g = globalThis as any;
  const prev = g.__miniAtomsStore;
  try {
    g.__miniAtomsStore = undefined;
    delete process.env.DATA_BACKEND;
    const demo = await getStore();
    assert.equal(typeof demo.createProject, 'function');
    assert.equal(typeof demo.deleteProject, 'function');

    g.__miniAtomsStore = undefined;
    process.env.DATA_BACKEND = 'supabase';
    await assert.rejects(() => getStore(), /DATA_BACKEND=supabase 需要/);
  } finally {
    g.__miniAtomsStore = prev;
    delete process.env.DATA_BACKEND;
  }
});
