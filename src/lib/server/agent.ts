import type { Store } from './store-types.ts';
import type { GenerateMode, SSEMessage, ArtifactFile } from '../core/types.ts';
import { buildPlan, versionTitle } from '../core/planner.ts';
import { buildUserPrompt, SYSTEM_PROMPT } from '../core/prompt.ts';
import { extractHtml, validateArtifact } from '../core/html.ts';
import { bundleFiles, inferTechStack, mergeArtifactFiles, parseArtifactFiles, serializeFiles } from '../core/bundle.ts';
import { generateDemoFiles } from '../core/demo.ts';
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
  const lastVersion = isIteration ? snapshot.versions[snapshot.versions.length - 1] : null;
  const currentFiles = lastVersion?.files ?? null;
  const currentContext = currentFiles
    ? serializeFiles(currentFiles)
    : lastVersion?.html
      ? `<FILE path="index.html">\n${lastVersion.html}\n</FILE>`
      : null;
  const demoMode = process.env.DEMO_MODE !== '0';

  await store.addMessage(projectId, 'user', prompt, 'request');
  const assistantMsg = await store.addMessage(projectId, 'assistant', '', 'working');

  const plan = buildPlan(prompt, isIteration);
  for (const step of plan) {
    await store.addActivity(assistantMsg.id, step.step, step.label, step.detail, 'plan', 'done');
    yield { event: 'plan', data: step };
  }

  if (mode === 'plan') {
    const brief = plan.map((p) => `${p.step}. ${p.label} — ${p.detail}`).join('\n');
    await store.addActivity(assistantMsg.id, plan.length + 1, 'Mike 输出 Plan，等待确认构建', brief, 'done', 'done');
    await store.updateMessage(assistantMsg.id, { content: brief, stage: 'plan' });
    yield { event: 'done', data: { mode: 'plan', steps: plan.length } };
    return;
  }

  let fullText = '';
  let files: ArtifactFile[] = [];
  let incremental: { written: number; total: number } | null = null;
  try {
    if (demoMode) {
      const generated = generateDemoFiles(prompt);
      files = generated.files;
      const serialized = serializeFiles(files);
      const chunkSize = 1024;
      for (let i = 0; i < serialized.length; i += chunkSize) {
        const chunk = serialized.slice(i, i + chunkSize);
        fullText += chunk;
        yield { event: 'delta', data: { chunk } };
      }
    } else {
      for await (const chunk of streamLLM([
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(prompt, currentContext) },
      ])) {
        fullText += chunk;
        yield { event: 'delta', data: { chunk } };
      }
      files = parseArtifactFiles(fullText);
      // 向后兼容：模型若只返回单文件 HTML，回退包装为 index.html
      if (!files.length) {
        const html = extractHtml(fullText);
        if (html) files = [{ path: 'index.html', content: html, type: 'text' }];
      }
      // 增量输出：迭代时模型只返回被修改的文件，与当前版本按 path 合并；
      // 模型若仍全量输出，合并退化为逐文件替换（与全量结果一致）
      if (isIteration && currentFiles && files.length) {
        const written = files.length;
        files = mergeArtifactFiles(currentFiles, files);
        incremental = { written, total: files.length };
      }
    }
  } catch (err: any) {
    yield { event: 'error', data: { message: err?.message || '生成失败' } };
    return;
  }

  const html = bundleFiles(files);
  const check = html ? validateArtifact(html) : { ok: false, reason: '无法从输出中解析完整多文件产物' };
  if (!check.ok) {
    yield { event: 'error', data: { message: `生成物校验失败：${check.reason}，已保留上一可用版本` } };
    return;
  }

  // 文件写入与校验事件：Terminal / Planner 与对话流同源
  let step = plan.length + 1;
  for (const f of files) {
    await store.addActivity(assistantMsg.id, step++, `写入 ${f.path}`, `${f.content.length} bytes`, 'file_write', 'done');
  }
  if (incremental) {
    await store.addActivity(
      assistantMsg.id, step++, '增量合并',
      `模型输出 ${incremental.written} 个变更文件，保留 ${incremental.total - incremental.written} 个未变更文件`,
      'command', 'done',
    );
  }
  await store.addActivity(assistantMsg.id, step++, '内联拼接与沙箱校验', 'CSS/JS 内联、图片转 data URL，通过 HTML 完整性与沙箱约束校验', 'command', 'done');

  const techStack = inferTechStack(files);
  const version = await store.addVersion(
    projectId, versionTitle(prompt, snapshot.versions.length + 1), html, prompt, files, techStack,
  );
  await store.updateMessage(assistantMsg.id, { content: `已交付 ${version.title}`, stage: version.id });
  await store.addActivity(assistantMsg.id, step, `已交付 ${version.title}`, `共 ${files.length} 个源文件，运行时快照 ${html.length} bytes`, 'done', 'done');
  yield {
    event: 'version',
    data: { versionId: version.id, versionNo: version.version_no, title: version.title, html, files, techStack },
  };
  yield { event: 'done', data: { mode: 'build', versionId: version.id, versionNo: version.version_no } };
}
