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

/** 校验生成物是否满足沙箱安全与可交互要求。 */
export function validateArtifact(html: string): { ok: boolean; reason?: string } {
  if (!html || !isHtmlLike(html)) return { ok: false, reason: '非完整 HTML 文档' };
  if (/<script[^>]+src=/i.test(html)) return { ok: false, reason: '包含外链脚本，沙箱下不可靠' };
  if (/<link[^>]+rel=["']?stylesheet/i.test(html)) return { ok: false, reason: '包含外链样式' };
  if (html.length < 50) return { ok: false, reason: '内容过短，疑似截断' };
  return { ok: true };
}
