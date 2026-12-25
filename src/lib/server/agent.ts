import type { Store } from './store-types.ts';
import type { GenerateMode, SSEMessage } from '../core/types.ts';
import { buildPlan, versionTitle } from '../core/planner.ts';
import { buildUserPrompt, SYSTEM_PROMPT } from '../core/prompt.ts';
import { extractHtml, validateArtifact } from '../core/html.ts';
import { generateDemoHtml } from '../core/demo.ts';
import { streamLLM } from './llm.ts';

export interface GenerateParams {
  store: Store;
  projectId: string;
  prompt: string;
  mode: GenerateMode;
}

export async function* runGenerate({ store, projectId, prompt, mode }: GenerateParams): AsyncGenerator<SSEMessage> {
  const snapshot = await store.getSnapshot(projectId);
  if (!snapshot) {
    yield { event: 'error', data: { message: '项目不存在' } };
    return;
  }
  const isIteration = snapshot.versions.length > 0;
  const currentHtml = isIteration ? snapshot.versions[snapshot.versions.length - 1].html : null;
  const demoMode = process.env.DEMO_MODE !== '0';

  await store.addMessage(projectId, 'user', prompt, 'request');
  const assistantMsg = await store.addMessage(projectId, 'assistant', '', 'working');

  const plan = buildPlan(prompt, isIteration);
  for (const step of plan) {
    await store.addActivity(assistantMsg.id, step.step, step.label, step.detail);
    yield { event: 'plan', data: step };
  }

  if (mode === 'plan') {
    const brief = plan.map((p) => `${p.step}. ${p.label} — ${p.detail}`).join('\n');
    await store.addActivity(assistantMsg.id, plan.length + 1, 'Mike 输出 Plan，等待确认构建', brief);
    await store.updateMessage(assistantMsg.id, { content: brief, stage: 'plan' });
    yield { event: 'done', data: { mode: 'plan', steps: plan.length } };
    return;
  }

  let fullText = '';
  try {
    if (demoMode) {
      const { html } = generateDemoHtml(prompt);
      const chunkSize = 1024;
      for (let i = 0; i < html.length; i += chunkSize) {
        const chunk = html.slice(i, i + chunkSize);
        fullText += chunk;
        yield { event: 'delta', data: { chunk } };
      }
    } else {
      for await (const chunk of streamLLM([
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(prompt, currentHtml) },
      ])) {
        fullText += chunk;
        yield { event: 'delta', data: { chunk } };
      }
    }
  } catch (err: any) {
    yield { event: 'error', data: { message: err?.message || '生成失败' } };
    return;
  }

  const html = extractHtml(fullText);
  const check = html ? validateArtifact(html) : { ok: false, reason: '无法从输出中解析完整 HTML' };
  if (!html || !check.ok) {
    yield { event: 'error', data: { message: `生成物校验失败：${check.reason}，已保留上一可用版本` } };
    return;
  }

  const version = await store.addVersion(projectId, versionTitle(prompt, snapshot.versions.length + 1), html, prompt);
  await store.updateMessage(assistantMsg.id, { content: `已交付 ${version.title}`, stage: version.id });
  await store.addActivity(assistantMsg.id, plan.length + 1, `已交付 ${version.title}`, 'HTML 完整性与沙箱约束校验通过');
  yield { event: 'version', data: { versionId: version.id, versionNo: version.version_no, title: version.title, html } };
  yield { event: 'done', data: { mode: 'build', versionId: version.id, versionNo: version.version_no } };
}
