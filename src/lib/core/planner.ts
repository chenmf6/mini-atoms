import type { PlanStep } from './types.ts';

/** Demo 模式与流式开场使用的规划步骤（对齐 Atoms Mike 的 brief → Alex 构建）。 */
export function buildPlan(prompt: string, isIteration: boolean): PlanStep[] {
  const topic = summarize(prompt, 18);
  if (isIteration) {
    return [
      { step: 1, label: 'Mike 读取现有版本与差异需求', detail: `对照当前 artifact，定位「${topic}」涉及的区域` },
      { step: 2, label: 'Alex 生成增量修改', detail: '保持既有功能与数据结构，输出完整更新后的多文件产物' },
      { step: 3, label: '校验并固化新版本', detail: '检查 HTML 完整性与沙箱约束，保存为新版本' },
    ];
  }
  return [
    { step: 1, label: 'Mike 拆解需求并生成 brief', detail: `明确目标、页面结构、交互与持久化要求：${topic}` },
    { step: 2, label: 'Alex 设计多文件应用', detail: '规划 index.html / CSS / JS / README 与 localStorage 数据模型' },
    { step: 3, label: 'Alex 编写可运行源码', detail: '实现真实交互、无外部依赖、响应式适配' },
    { step: 4, label: '校验并生成 Version 1', detail: '检查 HTML 完整性与沙箱安全，固化首个版本' },
  ];
}

export function versionTitle(prompt: string, versionNo: number): string {
  const t = summarize(prompt, 20);
  return `Version ${versionNo}: ${t}`;
}

export function projectTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  return cleaned.length > 32 ? cleaned.slice(0, 32) + '…' : cleaned || '未命名项目';
}

export function summarize(prompt: string, max: number): string {
  const s = (prompt || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max) + '…' : s || '应用';
}
