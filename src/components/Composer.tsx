'use client';
import { useState } from 'react';
import { ArrowUp, Hammer, ListTree } from 'lucide-react';
import type { GenerateMode } from '@/lib/core/types';

export function Composer({
  onSubmit,
  loading = false,
  placeholder = 'Ask Alex to build an app...',
  allowMode = true,
}: {
  onSubmit: (prompt: string, mode: GenerateMode) => void;
  loading?: boolean;
  placeholder?: string;
  allowMode?: boolean;
}) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<GenerateMode>('build');

  const submit = () => {
    const t = text.trim();
    if (!t || loading) return;
    setText('');
    onSubmit(t, mode);
  };

  return (
    <div className="card p-3">
      <textarea
        className="w-full resize-none px-2 py-1.5 text-sm outline-none bg-transparent min-h-[72px] placeholder:text-[#9a9aa4]"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
        placeholder={placeholder}
        disabled={loading}
      />
      <div className="flex items-center gap-2 pt-2 border-t border-[#f0f0ec]">
        {allowMode && (
          <div className="inline-flex rounded-lg bg-[#f3f3f0] p-0.5">
            <button
              type="button"
              onClick={() => setMode('build')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${mode === 'build' ? 'bg-white text-[#3149c9] shadow-sm font-medium' : 'text-[#6b6b76]'}`}
            >
              <Hammer size={13} /> Build
            </button>
            <button
              type="button"
              onClick={() => setMode('plan')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${mode === 'plan' ? 'bg-white text-[#3149c9] shadow-sm font-medium' : 'text-[#6b6b76]'}`}
            >
              <ListTree size={13} /> Plan
            </button>
          </div>
        )}
        <span className="text-[11px] text-[#9a9aa4] ml-1">Enter 发送 · Shift+Enter 换行</span>
        <span className="flex-1" />
        <button type="button" onClick={submit} disabled={!text.trim() || loading} className="btn btn-primary !px-3 !py-2" title="发送">
          <ArrowUp size={16} />
        </button>
      </div>
    </div>
  );
}
