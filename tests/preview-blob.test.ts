/**
 * PreviewFrame blob 加载方案的契约测试。
 *
 * 背景：动态重挂载的 sandbox srcdoc iframe 存在 Chrome 首绘吞帧缺陷
 * （DOM 就绪但合成层不产出，视觉空白）。修复：iframe 改用 blob URL
 * 真实导航。这里锁定三件事：
 *   1. blob 载荷（injectStorageShim 输出）必须是可独立加载的完整文档；
 *   2. blob URL 可在运行时创建与撤销（Node 与浏览器同一 API 契约）；
 *   3. 组件不得回退到 srcdoc 属性注入（回归守卫）。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('preview: blob 载荷契约 —— injectStorageShim 输出为可独立加载的完整文档', async () => {
  const { injectStorageShim } = await import('../src/lib/core/html.ts');
  const { validateArtifact } = await import('../src/lib/core/html.ts');
  const payload = injectStorageShim('<!DOCTYPE html><html><body><div class="wrap">ok</div></body></html>', {}, true);
  // 独立文档：完整 doxygen 开头与闭合结尾，blob 导航后可正常渲染
  assert.match(payload, /^<!DOCTYPE html>/i);
  assert.match(payload, /<\/html>\s*$/i);
  // 载荷本身仍需通过产物安全校验（无外链脚本/样式）
  assert.equal(validateArtifact(payload).ok, true, validateArtifact(payload).reason);
});

test('preview: blob URL 可在运行时创建并撤销', async () => {
  const { injectStorageShim } = await import('../src/lib/core/html.ts');
  const payload = injectStorageShim('<html><body>ok</body></html>', {}, true);
  const url = URL.createObjectURL(new Blob([payload], { type: 'text/html' }));
  assert.match(url, /^blob:/, '应返回 blob: 协议 URL');
  assert.doesNotThrow(() => URL.revokeObjectURL(url));
});

test('preview: PreviewFrame 必须走 blob 导航，不得回退到 srcdoc 注入（回归守卫）', () => {
  const raw = readFileSync(path.join(ROOT, 'src/components/PreviewFrame.tsx'), 'utf8');
  // 去除注释后校验，避免注释里的说明文字误伤断言
  const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.match(src, /src=\{blobUrl/, 'iframe 应使用 src={blobUrl} 真实导航');
  assert.doesNotMatch(src, /srcDoc=\{/, '禁止以 srcDoc 属性注入（首绘吞帧缺陷）');
  const sandbox = src.match(/sandbox="([^"]*)"/)?.[1] || '';
  assert.equal(sandbox, 'allow-scripts allow-forms allow-modals', `沙箱白名单不得放宽: ${sandbox}`);
  assert.doesNotMatch(sandbox, /allow-same-origin/);
});
