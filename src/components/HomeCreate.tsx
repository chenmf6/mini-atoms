'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Composer } from './Composer';
import type { GenerateMode } from '@/lib/core/types';

const STARTERS = [
  { icon: '✓', title: '待办任务清单', prompt: '做一个待办任务清单，支持添加、完成、筛选和清除已完成' },
  { icon: '¥', title: '个人记账本', prompt: '做一个记账本，可以记收入和支出，自动汇总余额' },
  { icon: '⏱', title: '专注番茄钟', prompt: '做一个番茄钟，25 分钟专注 5 分钟休息，记录完成次数' },
  { icon: '▦', title: '任务看板', prompt: '做一个看板，卡片可以在待办、进行中、已完成之间流转' },
  { icon: '⌗', title: '计算器', prompt: '做一个计算器，支持四则运算和键盘输入，保存历史' },
  { icon: '✦', title: '产品落地页', prompt: '生成一个产品落地页，带主题切换和预约表单' },
];

export function HomeCreate() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const create = async (prompt: string, mode: GenerateMode) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建失败');
      const params = new URLSearchParams({ prompt, mode, auto: '1' });
      router.push(`/workspace/${data.project.id}?${params.toString()}`);
    } catch (e: any) {
      setError(e.message || '请求失败');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-6 py-10">
      <div className="text-center mb-9">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ecf1ff] text-[#425ce1] text-xs font-medium mb-5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#425ce1]" /> Mini Atoms · AI Agent Builder
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
          Ideas in. Products out.
        </h1>
        <p className="text-[#6b6b76] mt-3 text-sm">用一句话描述需求，智能体规划并生成可交互、可持久化的网页应用</p>
      </div>

      <Composer onSubmit={create} loading={loading} placeholder="Ask Alex to build a todo app, a ledger, a dashboard..." />
      {error && <p className="text-xs text-[#c9444a] mt-2 px-1">{error}</p>}

      <div className="mt-9">
        <div className="text-xs font-semibold uppercase tracking-wide text-[#9a9aa4] mb-3">从模板开始</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {STARTERS.map((s) => (
            <button
              key={s.title}
              type="button"
              disabled={loading}
              onClick={() => create(s.prompt, 'build')}
              className="card p-3.5 text-left hover:border-[#425ce1] transition-colors cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-lg bg-[#ecf1ff] text-[#425ce1] grid place-items-center text-sm mb-2.5">{s.icon}</div>
              <div className="text-sm font-medium group-hover:text-[#425ce1]">{s.title}</div>
              <div className="text-[11px] text-[#9a9aa4] mt-0.5 truncate">{s.prompt}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
