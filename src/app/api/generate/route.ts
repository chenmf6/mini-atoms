import { getStore } from '@/lib/server/store';
import { runGenerate } from '@/lib/server/agent';
import { encodeSSE } from '@/lib/core/sse';
import type { GenerateMode } from '@/lib/core/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return new Response(encodeSSE('error', { message: '请求体不是合法 JSON' }), {
      status: 400, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  }
  const projectId = String(body?.projectId || '').trim();
  const prompt = String(body?.prompt || '').trim();
  const mode: GenerateMode = body?.mode === 'plan' ? 'plan' : 'build';
  if (!projectId || !prompt) {
    return new Response(encodeSSE('error', { message: 'projectId 与 prompt 不能为空' }), {
      status: 400, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  }

  const store = await getStore();
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const msg of runGenerate({ store, projectId, prompt, mode })) {
          controller.enqueue(encoder.encode(encodeSSE(msg.event, msg.data)));
        }
      } catch (err: any) {
        controller.enqueue(encoder.encode(encodeSSE('error', { message: err?.message || '内部错误' })));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
