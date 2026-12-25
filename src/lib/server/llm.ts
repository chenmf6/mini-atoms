/** OpenAI 兼容 /chat/completions 流式客户端（仅服务端使用）。 */

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function* streamLLM(messages: LLMMessage[]): AsyncGenerator<string> {
  const base = (process.env.LLM_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, '');
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL || 'glm-4-flash';
  if (!apiKey) throw new Error('LLM_API_KEY 未配置（或设置 DEMO_MODE=1 使用内置生成）');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, stream: true, temperature: 0.7 }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      throw new Error(`LLM HTTP ${res.status}: ${text.slice(0, 300)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('data:')) continue;
        const payload = s.slice(5).trim();
        if (payload === '[DONE]') return;
        try {
          const json = JSON.parse(payload);
          const chunk = json.choices?.[0]?.delta?.content;
          if (typeof chunk === 'string' && chunk) yield chunk;
        } catch { /* 忽略非 JSON 心跳行 */ }
      }
    }
  } finally {
    clearTimeout(timer);
  }
}
