import type { SSEMessage, SSEEventName } from './types.ts';

const ALLOWED: SSEEventName[] = ['plan', 'delta', 'version', 'done', 'error'];

/** 服务端编码一条 SSE 帧。 */
export function encodeSSE(event: SSEEventName, data: unknown): string {
  const payload = JSON.stringify(data).replace(/\n/g, '\\n');
  return `event: ${event}\ndata: ${payload}\n\n`;
}

/** 解析 SSE 文本流（用于测试与客户端兜底）。 */
/** 增量 SSE 解析器：适配 fetch 流式 chunk 跨帧边界。 */
export function createSSEParser() {
  let buffer = '';
  return {
    push(chunk: string): SSEMessage[] {
      buffer += chunk;
      const parts = buffer.split(/\n\n+/);
      buffer = parts.pop() ?? '';
      return parts.flatMap(parseSSE);
    },
    flush(): SSEMessage[] {
      const rest = buffer.trim() ? parseSSE(buffer) : [];
      buffer = '';
      return rest;
    },
  };
}

export function parseSSE(text: string): SSEMessage[] {
  const out: SSEMessage[] = [];
  for (const frame of text.split(/\n\n+/)) {
    if (!frame.trim()) continue;
    let event = '';
    const dataLines: string[] = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!ALLOWED.includes(event as SSEEventName)) continue;
    const raw = dataLines.join('\n');
    try {
      out.push({ event: event as SSEEventName, data: raw ? JSON.parse(raw) : null });
    } catch {
      out.push({ event: event as SSEEventName, data: raw });
    }
  }
  return out;
}
