/**
 * 多文件产物解析与运行时内联拼接（零第三方依赖）。
 * 产物模型为 ArtifactFile[]；Preview 是它的运行时快照（runtime bundle）。
 */

import type { ArtifactFile, ArtifactFileType } from './types.ts';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i;

/** 归一化路径：去前导 ./，拒绝 .. 穿越与绝对路径。非法返回 null。 */
export function normalizePath(raw: string): string | null {
  const p = (raw || '').trim().replace(/\\/g, '/');
  if (!p || p.startsWith('/') || /^[a-z]:/i.test(p)) return null;
  const parts: string[] = [];
  for (const seg of p.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') return null;
    parts.push(seg);
  }
  return parts.length ? parts.join('/') : null;
}

function detectType(path: string, content: string): ArtifactFileType {
  if (IMAGE_EXT.test(path) || /^\s*data:image\//i.test(content)) return 'image';
  return 'text';
}

/**
 * 解析模型输出的 <FILE path="..."> ... </FILE> 分隔符格式。
 * 路径归一化并拒绝越界；容错「漏写 </FILE>」与「末尾输出被截断」：
 * 每个块以 </FILE> 或下一个 <FILE> 或文本末尾为界，避免整份输出因截断而全丢。
 * 无匹配时返回空数组（由调用方回退单文件 HTML 解析）。
 */
export function parseArtifactFiles(raw: string): ArtifactFile[] {
  if (!raw || typeof raw !== 'string') return [];
  const openRe = /<FILE\s+path=["']([^"']+)["']\s*>/gi;
  const opens: Array<{ path: string; start: number; bodyStart: number }> = [];
  for (const m of raw.matchAll(openRe)) {
    opens.push({ path: m[1], start: m.index ?? 0, bodyStart: (m.index ?? 0) + m[0].length });
  }
  const files: ArtifactFile[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < opens.length; i++) {
    const cur = opens[i];
    const region = raw.slice(cur.bodyStart, i + 1 < opens.length ? opens[i + 1].start : raw.length);
    const closeIdx = region.search(/<\/FILE\s*>/i);
    const content = (closeIdx >= 0 ? region.slice(0, closeIdx) : region)
      .replace(/^\r?\n/, '').replace(/\r?\n$/, '');
    const path = normalizePath(cur.path);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    files.push({ path, content, type: detectType(path, content) });
  }
  return files;
}

/** 将 ArtifactFile[] 序列化为 <FILE> 格式，供流式 delta 与迭代上下文使用。 */
export function serializeFiles(files: ArtifactFile[]): string {
  return files
    .map((f) => `<FILE path="${f.path}">\n${f.content}\n</FILE>`)
    .join('\n');
}

/**
 * 增量合并：模型迭代时只输出被修改的文件（patch），与当前版本按 path 合并。
 * patch 覆盖同 path 文件、新 path 追加、未提及的文件原样保留；
 * 模型若仍全量输出，合并退化为逐文件替换（与全量结果一致，天然兼容）。
 * 不支持删除文件（产物模型无此需求）；路径经 normalizePath 归一化。
 */
export function mergeArtifactFiles(current: ArtifactFile[], patch: ArtifactFile[]): ArtifactFile[] {
  // patch 按归一化 path 建索引，并修正对象上的 path（如 './js/app.js' → 'js/app.js'）
  const patchMap = new Map<string, ArtifactFile>();
  for (const f of patch) {
    const p = normalizePath(f.path);
    if (p && !patchMap.has(p)) patchMap.set(p, { ...f, path: p });
  }
  const merged: ArtifactFile[] = [];
  const consumed = new Set<string>();
  for (const f of current) {
    const p = normalizePath(f.path);
    const next = p ? patchMap.get(p) : undefined;
    if (next) {
      consumed.add(p!);
      merged.push(next);
    } else {
      merged.push(f);
    }
  }
  for (const [p, f] of patchMap) {
    if (!consumed.has(p)) merged.push(f);
  }
  return merged;
}

/** 按文件扩展名推断 Overview 技术栈标签。 */
export function inferTechStack(files: ArtifactFile[]): string[] {
  const tags = new Set<string>();
  for (const f of files) {
    const p = f.path.toLowerCase();
    if (p.endsWith('.html')) tags.add('HTML');
    if (p.endsWith('.css')) tags.add('CSS');
    if (p.endsWith('.js') || p.endsWith('.mjs')) tags.add('JavaScript');
    if (p.endsWith('.ts') || p.endsWith('.tsx')) tags.add('TypeScript');
    if (p.endsWith('.jsx') || p.endsWith('.tsx')) tags.add('React');
    if (p.endsWith('.json')) tags.add('JSON');
    if (p.endsWith('.md')) tags.add('Markdown');
    if (f.type === 'image') tags.add('Assets');
  }
  return [...tags];
}

/** 估算 base64 图片字节数（用于 Assets 视图展示）。 */
export function imageByteSize(content: string): number {
  const comma = content.indexOf(',');
  const b64 = comma >= 0 ? content.slice(comma + 1) : content;
  return Math.floor((b64.length * 3) / 4);
}

function buildMap(files: ArtifactFile[]): Map<string, ArtifactFile> {
  const m = new Map<string, ArtifactFile>();
  for (const f of files) {
    const p = normalizePath(f.path);
    if (p) m.set(p, f);
  }
  return m;
}

/** 按 baseDir 解析相对路径（允许 ../ 回退，但不允许越过根）；非法返回 null。 */
function resolveRelative(baseDir: string, ref: string): string | null {
  const clean = ref.split(/[?#]/)[0].trim().replace(/\\/g, '/');
  if (!clean || /^(data:|https?:|\/\/|\/)/i.test(clean)) return null;
  const segments = baseDir ? baseDir.split('/').filter(Boolean) : [];
  for (const seg of clean.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!segments.length) return null;
      segments.pop();
    } else {
      segments.push(seg);
    }
  }
  return segments.length ? segments.join('/') : null;
}

/** 是否为本地相对路径（非外链/协议相对/data/锚点）。 */
function isLocalRef(ref: string): boolean {
  return Boolean(ref) && !/^(data:|https?:|#|\/\/)/i.test(ref);
}

/** 将资源路径替换为 data URL；无法解析或已是外链/data URL 时原样返回。 */
function resolveAsset(ref: string, map: Map<string, ArtifactFile>, baseDir = ''): string | null {
  if (!ref || /^(data:|https?:|#|\/\/)/i.test(ref)) return null;
  const p = resolveRelative(baseDir, ref);
  if (!p) return null;
  const file = map.get(p);
  if (!file || file.type !== 'image') return null;
  return file.content;
}

function inlineCssUrls(css: string, map: Map<string, ArtifactFile>, baseDir = ''): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, _q, ref) => {
    const url = resolveAsset(ref, map, baseDir);
    return url ? `url("${url}")` : full;
  });
}

function inlineImgSrc(html: string, map: Map<string, ArtifactFile>): string {
  return html.replace(/(<img\b[^>]*\bsrc=)(["'])([^"']+)\2/gi, (full, prefix, quote, ref) => {
    const url = resolveAsset(ref, map);
    return url ? `${prefix}${quote}${url}${quote}` : full;
  });
}

/**
 * 将多文件产物内联拼接为单页 HTML 字符串（Preview 的运行时快照）。
 * 规则：index.html 为骨架，CSS 内联进 <style>，JS 内联进 <script>，
 * 图片路径换 data URL；单入口、不做跨文件 ESM import。
 */
export function bundleFiles(files: ArtifactFile[]): string {
  const map = buildMap(files);
  const skeleton = map.get('index.html')?.content ?? files.find((f) => /\.html?$/i.test(f.path))?.content;
  if (!skeleton) return '';

  // CSS：<link rel="stylesheet" href="..."> → <style>...</style>
  // 本地相对路径但产物中缺失时移除标签，避免残留 <link> 被误判为外链样式。
  let html = skeleton.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, (full) => {
    const href = full.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!href) return full;
    const hrefPath = normalizePath(href);
    const css = hrefPath ? map.get(hrefPath)?.content : undefined;
    const cssDir = hrefPath ? hrefPath.split('/').slice(0, -1).join('/') : '';
    if (css !== undefined) return `<style>\n${inlineCssUrls(css, map, cssDir)}\n</style>`;
    return isLocalRef(href) ? '' : full;
  });

  // JS：<script src="..."></script> → <script>...</script>
  // 本地相对路径但产物中缺失（如输出截断导致 js/app.js 未生成）时移除空壳标签，
  // 避免残留 <script src="js/app.js"> 被误判为外链；真正的外链 http(s):// 保留由校验拦截。
  html = html.replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (full, src) => {
    const js = map.get(normalizePath(src) || '')?.content;
    if (js !== undefined) return `<script>\n${js}\n</script>`;
    return isLocalRef(src) ? '' : full;
  });

  // 图片：<img src="assets/..."> 与 CSS url(...)
  html = inlineImgSrc(html, map);
  html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (full, css) =>
    `<style>${inlineCssUrls(css, map)}</style>`);

  return html;
}
