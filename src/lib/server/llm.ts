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
  const maxTokens = Number(process.env.LLM_MAX_TOKENS || 8192);
  if (!apiKey) throw new Error('LLM_API_KEY 未配置（或设置 DEMO_MODE=1 使用内置生成）');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  const startedAt = Date.now();
  const tag = `[llm] ${model} @ ${base}`;
  console.log(`${tag} 请求开始 (messages=${messages.length}, max_tokens=${maxTokens})`);
  let bytes = 0;
  let firstChunkAt = 0;
  let finishReason = '';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, stream: true, temperature: 0.7, max_tokens: maxTokens }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      console.error(`${tag} 失败 HTTP ${res.status}: ${text.slice(0, 200)}`);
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
          if (json.choices?.[0]?.finish_reason) finishReason = json.choices[0].finish_reason;
          const chunk = json.choices?.[0]?.delta?.content;
          if (typeof chunk === 'string' && chunk) {
            if (!firstChunkAt) {
              firstChunkAt = Date.now();
              console.log(`${tag} 首字 ${firstChunkAt - startedAt}ms`);
            }
            bytes += chunk.length;
            yield chunk;
          }
        } catch { /* 忽略非 JSON 心跳行 */ }
      }
    }
    console.log(`${tag} 完成 ${Date.now() - startedAt}ms, 输出 ${bytes} chars, finish_reason=${finishReason || 'unknown'}${finishReason === 'length' ? ' (达到 max_tokens 上限，输出被截断)' : ''}`);
  } catch (err: any) {
    console.error(`${tag} 异常 ${Date.now() - startedAt}ms: ${err?.name === 'AbortError' ? '超时 120s 中止' : err?.message || err}`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
