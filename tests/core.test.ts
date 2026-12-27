import test from 'node:test';
import assert from 'node:assert/strict';
import { extractHtml, validateArtifact, isHtmlLike, injectStorageShim } from '../src/lib/core/html.ts';
import { encodeSSE, parseSSE } from '../src/lib/core/sse.ts';
import { slugify, isValidSlug, uniqueSlug } from '../src/lib/core/slug.ts';
import { generateDemoHtml, generateDemoFiles, matchTemplateId } from '../src/lib/core/demo.ts';
import { buildPlan, projectTitle, versionTitle } from '../src/lib/core/planner.ts';
import { buildUserPrompt, SYSTEM_PROMPT } from '../src/lib/core/prompt.ts';
import {
  normalizePath, parseArtifactFiles, serializeFiles, bundleFiles, inferTechStack, imageByteSize, mergeArtifactFiles,
} from '../src/lib/core/bundle.ts';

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
  assert.match(SYSTEM_PROMPT, /<FILE path=/);
  assert.match(buildUserPrompt('加个按钮', '<FILE path="index.html">\n<html></html>\n</FILE>'), /Existing application source files/);
  assert.doesNotMatch(buildUserPrompt('新建应用'), /Existing application source files/);
});

test('bundle: normalizePath 归一化并拒绝路径穿越', () => {
  assert.equal(normalizePath('./styles/main.css'), 'styles/main.css');
  assert.equal(normalizePath('  js/app.js  '), 'js/app.js');
  assert.equal(normalizePath('../secret.txt'), null);
  assert.equal(normalizePath('/etc/passwd'), null);
  assert.equal(normalizePath('a/../../b'), null);
});

test('bundle: parseArtifactFiles 解析多文件并识别图片', () => {
  const raw = [
    'Here is the app:',
    '<FILE path="./index.html">\n<!DOCTYPE html><html><body>hi</body></html>\n</FILE>',
    '<FILE path="assets/logo.png">\n' + 'data:image/png;base64,iVBORw0KGgo=\n</FILE>',
    '<FILE path="../evil.txt">\nblocked\n</FILE>',
    '<FILE path="README.md">\n# Demo\n</FILE>',
  ].join('\n');
  const files = parseArtifactFiles(raw);
  assert.equal(files.length, 3);
  assert.equal(files[0].path, 'index.html');
  assert.equal(files[0].type, 'text');
  assert.equal(files[1].path, 'assets/logo.png');
  assert.equal(files[1].type, 'image');
  assert.deepEqual(files.map((f) => f.path), ['index.html', 'assets/logo.png', 'README.md']);
  assert.match(serializeFiles(files), /<FILE path="index.html">/);
});

test('bundle: bundleFiles 内联 CSS/JS 与图片 data URL，输出通过 validateArtifact', () => {
  const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
  const files = [
    { path: 'index.html', type: 'text' as const, content: '<!DOCTYPE html><html><head><link rel="stylesheet" href="styles/main.css"></head><body><img src="assets/logo.png"><script src="js/app.js"></script></body></html>' },
    { path: 'styles/main.css', type: 'text' as const, content: 'body{background:url("../assets/logo.png") no-repeat}' },
    { path: 'js/app.js', type: 'text' as const, content: 'document.body.dataset.ready="1";localStorage.setItem("k","v");' },
    { path: 'assets/logo.png', type: 'image' as const, content: logo },
    { path: 'README.md', type: 'text' as const, content: '# Demo App' },
  ];
  const html = bundleFiles(files);
  assert.equal(validateArtifact(html).ok, true, validateArtifact(html).reason);
  assert.doesNotMatch(html, /<link\b[^>]*stylesheet/i);
  assert.doesNotMatch(html, /<script\b[^>]*src=/i);
  assert.match(html, /<style>/);
  assert.match(html, /document\.body\.dataset\.ready/);
  assert.ok(html.includes(logo), '图片应替换为 data URL');
  assert.doesNotMatch(html, /src="assets\/logo\.png"/);
  assert.doesNotMatch(html, /url\("\.\.\/assets\/logo\.png"\)/);
  assert.deepEqual(inferTechStack(files).sort(), ['Assets', 'CSS', 'HTML', 'JavaScript', 'Markdown']);
  assert.ok(imageByteSize(logo) > 0);
});

test('demo: 全部模板产出多文件集合且 bundleFiles 与 generateDemoHtml 一致', () => {
  for (const prompt of ['待办清单', '记账本', '番茄钟', '计算器', '看板', '落地页', '随便做个应用']) {
    const { files } = generateDemoFiles(prompt);
    const paths = files.map((f) => f.path);
    assert.deepEqual(paths, ['index.html', 'styles/main.css', 'js/app.js', 'assets/logo.svg', 'README.md']);
    assert.equal(files.filter((f) => f.type === 'image').length, 1);
    const bundled = bundleFiles(files);
    assert.equal(validateArtifact(bundled).ok, true, `bundle failed: ${prompt}`);
    assert.equal(bundled, generateDemoHtml(prompt).html, `html mismatch: ${prompt}`);
  }
});

test('bundle: mergeArtifactFiles 增量合并（覆盖/追加/保留/全量替换）', () => {
  const current = [
    { path: 'index.html', type: 'text' as const, content: 'HTML-v1' },
    { path: 'styles/main.css', type: 'text' as const, content: 'CSS-v1' },
    { path: 'js/app.js', type: 'text' as const, content: 'JS-v1' },
  ];
  // 1. 覆盖 + 保留：只改 CSS
  const merged = mergeArtifactFiles(current, [{ path: 'styles/main.css', type: 'text', content: 'CSS-v2' }]);
  assert.deepEqual(merged.map((f) => f.content), ['HTML-v1', 'CSS-v2', 'JS-v1']);
  // 2. 追加新文件
  const added = mergeArtifactFiles(current, [{ path: 'js/extra.js', type: 'text', content: 'EXTRA' }]);
  assert.equal(added.length, 4);
  assert.ok(added.some((f) => f.path === 'js/extra.js'));
  // 3. 全量替换（模型不守约时退化为逐文件替换）
  const full = mergeArtifactFiles(current, [
    { path: 'index.html', type: 'text', content: 'HTML-v2' },
    { path: 'styles/main.css', type: 'text', content: 'CSS-v2' },
    { path: 'js/app.js', type: 'text', content: 'JS-v2' },
  ]);
  assert.deepEqual(full.map((f) => f.content), ['HTML-v2', 'CSS-v2', 'JS-v2']);
  // 4. 空 patch 返回等价副本；路径归一化（./ 前缀）也能命中
  assert.deepEqual(mergeArtifactFiles(current, []), current);
  const norm = mergeArtifactFiles(current, [{ path: './js/app.js', type: 'text', content: 'JS-norm' }]);
  assert.equal(norm.find((f) => f.path === 'js/app.js')?.content, 'JS-norm');
});

test('prompt: 迭代契约要求增量输出', () => {
  assert.match(buildUserPrompt('改主题色', '<FILE path="index.html">\n...</FILE>'), /ONLY the <FILE path="..."> blocks that need to change/);
  assert.doesNotMatch(buildUserPrompt('改主题色', '<FILE path="index.html">\n...</FILE>'), /COMPLETE updated set/);
  assert.match(SYSTEM_PROMPT, /incremental update request, output ONLY the files that need modification/);
});

test('bundle: parseArtifactFiles 容错漏写 </FILE> 与末尾截断', () => {
  const truncated = [
    '<FILE path="index.html">',
    '<!DOCTYPE html><html><head><link rel="stylesheet" href="styles/main.css"></head><body><script src="js/app.js"></script></body></html>',
    '<FILE path="styles/main.css">',
    ':root { --bg: #f8f8f6; } .delete-btn { border-radius: 6px;', // 截断在 CSS 中途，无 </FILE>
  ].join('\n');
  const files = parseArtifactFiles(truncated);
  assert.deepEqual(files.map((f) => f.path), ['index.html', 'styles/main.css']);
  assert.match(files[0].content, /<\/html>/);
  assert.match(files[1].content, /--bg/);
});

test('bundle: 本地脚本/样式引用在产物中缺失时移除，不误判为外链（截断回归）', () => {
  const files = [
    { path: 'index.html', type: 'text' as const, content: '<!DOCTYPE html><html><head><link rel="stylesheet" href="styles/main.css"></head><body><p>hello world content here</p><script src="js/app.js"></script></body></html>' },
    { path: 'styles/main.css', type: 'text' as const, content: ':root { --bg: #f8f8f6; }' },
  ];
  const html = bundleFiles(files);
  assert.equal(validateArtifact(html).ok, true, validateArtifact(html).reason);
  assert.doesNotMatch(html, /<script\b[^>]*src=/i, '缺失的本地脚本标签应被移除');
  assert.doesNotMatch(html, /<link\b[^>]*stylesheet/i, '缺失的本地样式标签应被移除');
  assert.match(html, /<style>/);
});

test('validateArtifact: 精确区分外链脚本与未内联的本地脚本', () => {
  assert.match(validateArtifact('<!DOCTYPE html><html><body><script src="https://cdn.example/a.js"></script><p>content here</p></body></html>').reason!, /外链脚本/);
  const local = validateArtifact('<!DOCTYPE html><html><body><script src="js/app.js"></script><p>content here</p></body></html>');
  assert.equal(local.ok, false);
  assert.match(local.reason!, /产物不完整/);
  assert.match(local.reason!, /js\/app\.js/);
});
