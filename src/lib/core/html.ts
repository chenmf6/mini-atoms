/** 从模型输出中稳健提取完整单文件 HTML。 */

const FENCE_RE = /```(?:html|htm)?\s*\n([\s\S]*?)```/gi;

export function extractHtml(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let candidate: string | null = null;

  // 1) 优先取 ```html 代码块（若多个，取最长且含 <!DOCTYPE 或 <html 的）
  const blocks: string[] = [];
  for (const m of raw.matchAll(FENCE_RE)) {
    if (m[1]) blocks.push(m[1].trim());
  }
  const htmlBlocks = blocks.filter(isHtmlLike);
  if (htmlBlocks.length) {
    candidate = htmlBlocks.sort((a, b) => b.length - a.length)[0];
  }

  // 2) 回退：从 <!DOCTYPE 或 <html 起截取到末尾
  if (!candidate) {
    const start = raw.search(/<!doctype\s+html|<html[\s>]/i);
    if (start >= 0) {
      const tail = raw.slice(start).trim();
      const endFence = tail.search(/\n```/);
      candidate = (endFence >= 0 ? tail.slice(0, endFence) : tail).trim();
    }
  }

  if (!candidate || !isHtmlLike(candidate)) return null;
  // 去掉尾部可能残留的解释文字
  const lastClose = Math.max(
    candidate.toLowerCase().lastIndexOf('</html>'),
    candidate.toLowerCase().lastIndexOf('</body>')
  );
  if (lastClose >= 0) {
    candidate = candidate.slice(0, lastClose + '</html>'.length);
  }
  return candidate.trim();
}

export function isHtmlLike(s: string): boolean {
  return /<!doctype\s+html|<html[\s>]/i.test(s) && /<body[\s>]|<div[\s>]|<h1[\s>]/i.test(s);
}

/**
 * 为严格沙箱 iframe 注入 localStorage 代理 shim。
 * opaque origin 下原生 localStorage 不可用；shim 在内存同步读写，
 * 并通过 postMessage 把状态持久化到父页面（按 namespace 隔离）。
 */
export function injectStorageShim(html: string, seed: Record<string, string> = {}, silent = false): string {
  const safeSeed = JSON.stringify(seed).replace(/</g, '\\u003c');
  const shim = `<script>(function(){var cache=${safeSeed};var silent=${silent ? 'true' : 'false'};function save(){if(silent)return;try{parent.postMessage({__atoms_storage:true,data:cache},'*')}catch(e){}}Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:function(k){return Object.prototype.hasOwnProperty.call(cache,k)?String(cache[k]):null},setItem:function(k,v){cache[String(k)]=String(v);save()},removeItem:function(k){delete cache[String(k)];save()},clear:function(){cache={};save()},key:function(i){return Object.keys(cache)[i]||null},get length(){return Object.keys(cache).length}}});})();<\/script>`;
  const headIdx = html.search(/<head[^>]*>/i);
  if (headIdx >= 0) {
    const insertAt = headIdx + html.slice(headIdx).match(/<head[^>]*>/i)![0].length;
    return html.slice(0, insertAt) + shim + html.slice(insertAt);
  }
  return html.replace(/(<!doctype[^>]*>)/i, '$1' + shim);
}

/** 校验生成物是否满足沙箱安全与可交互要求。 */
export function validateArtifact(html: string): { ok: boolean; reason?: string } {
  if (!html || !isHtmlLike(html)) return { ok: false, reason: '非完整 HTML 文档' };
  const scriptSrc = html.match(/<script[^>]+src=["']([^"']+)["']/i)?.[1];
  if (scriptSrc) {
    return /^(https?:|\/\/)/i.test(scriptSrc)
      ? { ok: false, reason: '包含外链脚本，沙箱下不可靠' }
      : { ok: false, reason: `产物不完整：本地脚本 ${scriptSrc} 未内联（可能输出被截断）` };
  }
  const linkHref = html.match(/<link[^>]+rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["']/i)?.[1]
    ?? html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']?stylesheet/i)?.[1];
  if (linkHref) {
    return /^(https?:|\/\/)/i.test(linkHref)
      ? { ok: false, reason: '包含外链样式' }
      : { ok: false, reason: `产物不完整：本地样式 ${linkHref} 未内联（可能输出被截断）` };
  }
  if (html.length < 50) return { ok: false, reason: '内容过短，疑似截断' };
  return { ok: true };
}
