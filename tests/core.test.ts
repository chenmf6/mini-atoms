import test from 'node:test';
import assert from 'node:assert/strict';
import { extractHtml, validateArtifact, isHtmlLike, injectStorageShim } from '../src/lib/core/html.ts';
import { encodeSSE, parseSSE } from '../src/lib/core/sse.ts';
import { slugify, isValidSlug, uniqueSlug } from '../src/lib/core/slug.ts';
import { generateDemoHtml, matchTemplateId } from '../src/lib/core/demo.ts';
import { buildPlan, projectTitle, versionTitle } from '../src/lib/core/planner.ts';
import { buildUserPrompt, SYSTEM_PROMPT } from '../src/lib/core/prompt.ts';

test('extractHtml: 提取 ```html 代码块', () => {
  const raw = 'Sure!\n```html\n<!DOCTYPE html><html><body><div>hi</div></body></html>\n```\nDone.';
  const out = extractHtml(raw);
  assert.ok(out);
  assert.match(out!, /^<!DOCTYPE html>/i);
  assert.equal(validateArtifact(out!).ok, true);
});

test('extractHtml: 无代码块时回退截取 DOCTYPE', () => {
  const raw = 'Here it is: <!DOCTYPE html><html><body><h1>Hello</h1></body></html> extra text';
  const out = extractHtml(raw);
  assert.ok(out);
  assert.ok(out!.endsWith('</html>'));
});

test('extractHtml / isHtmlLike: 拒绝空值与碎片', () => {
  assert.equal(extractHtml(''), null);
  assert.equal(extractHtml('no html here'), null);
  assert.equal(isHtmlLike('<div>fragment</div>'), false);
  assert.equal(validateArtifact('<html><body>short</body></html>').ok, false);
});

test('validateArtifact: 拒绝外链脚本与样式', () => {
  const html = '<!DOCTYPE html><html><body><script src="https://cdn.example/a.js"></script><p>content here</p></body></html>';
  assert.equal(validateArtifact(html).ok, false);
  assert.match(validateArtifact(html).reason!, /外链脚本/);
});

test('sse: 编码与解析往返', () => {
  const events = [
    encodeSSE('plan', { step: 1, label: 'Mike 拆解需求' }),
    encodeSSE('delta', { chunk: '<!DOCTYPE html>\n' }),
    encodeSSE('version', { versionNo: 1, title: 'Version 1: demo' }),
    encodeSSE('done', { ok: true }),
  ].join('');
  const parsed = parseSSE(events);
  assert.equal(parsed.length, 4);
  assert.deepEqual(parsed.map((p) => p.event), ['plan', 'delta', 'version', 'done']);
  assert.equal((parsed[0].data as any).step, 1);
  assert.equal((parsed[3].data as any).ok, true);
});

test('slug: 生成与校验符合 6–30 位规则', () => {
  const s = slugify('My Todo List App!');
  assert.ok(isValidSlug(s), `invalid slug: ${s}`);
  assert.ok(s.length >= 6 && s.length <= 30);
  assert.ok(isValidSlug(uniqueSlug('a', 'ab12')));
  assert.equal(isValidSlug('ab'), false);
  assert.equal(isValidSlug('Upper_Case'), false);
});

test('demo: 所有关键词模板均产出完整、可交互、持久化的 HTML', () => {
  const cases: Array<[string, string]> = [
    ['做一个待办任务清单', 'todo'],
    ['帮我记记账本和预算', 'ledger'],
    ['番茄钟专注计时器', 'pomodoro'],
    ['来个计算器', 'calculator'],
    ['做一个看板 kanban', 'kanban'],
    ['生成产品落地页官网', 'landing'],
    ['随便做个应用', 'generic'],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(matchTemplateId(prompt), expected, `template mismatch: ${prompt}`);
    const { html, templateId } = generateDemoHtml(prompt);
    assert.equal(templateId, expected);
    assert.equal(validateArtifact(html).ok, true, `invalid artifact for ${expected}`);
    assert.match(html, /localStorage/, `${expected} 缺少持久化`);
    assert.match(html, /addEventListener|onclick|function render/, `${expected} 缺少交互`);
  }
});

test('injectStorageShim: 注入代理且转义种子中的 </script>', () => {
  const html = '<!DOCTYPE html><html><head><title>t</title></head><body><div>hi</div></body></html>';
  const out = injectStorageShim(html, { 'mini_atoms_todos': '</script><evil>' });
  assert.match(out, /__atoms_storage/);
  assert.match(out, /Object\.defineProperty\(window,'localStorage'/);
  assert.doesNotMatch(out, /<\/script><evil>/);
  assert.match(out, /\\u003c\/script/);
  assert.ok(out.indexOf('__atoms_storage') < out.indexOf('<title>'), 'shim 应注入在 head 前部');
  assert.match(injectStorageShim(html, {}, true), /var silent=true/);
  assert.match(injectStorageShim(html, {}, false), /var silent=false/);
});

test('planner / prompt: 规划步骤与上下文组装', () => {
  const plan = buildPlan('做一个待办清单', false);
  assert.equal(plan.length, 4);
  assert.equal(plan[0].step, 1);
  assert.equal(buildPlan('把主题改成绿色', true).length, 3);
  assert.match(versionTitle('做一个待办清单', 2), /^Version 2:/);
  assert.equal(projectTitle('   '), '未命名项目');
  assert.match(SYSTEM_PROMPT, /localStorage/);
  assert.match(buildUserPrompt('加个按钮', '<html></html>'), /Existing application HTML/);
  assert.doesNotMatch(buildUserPrompt('新建应用'), /Existing application HTML/);
});
