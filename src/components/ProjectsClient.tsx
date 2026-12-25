'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Star, ExternalLink, Clock, Plus, Layers } from 'lucide-react';
import type { Project } from '@/lib/core/types';

const STAR_KEY = 'atoms:starred-projects';

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function ProjectsClient({ projects }: { projects: Project[] }) {
  const [tab, setTab] = useState<'all' | 'starred'>('all');
  const [starred, setStarred] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STAR_KEY);
      setStarred(raw ? JSON.parse(raw) : []);
    } catch {
      setStarred([]);
    }
  }, []);

  const toggleStar = (id: string) => {
    setStarred((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { window.localStorage.setItem(STAR_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const list = tab === 'starred' ? projects.filter((p) => starred.includes(p.id)) : projects;

  return (
    <div className="max-w-5xl mx-auto w-full px-8 py-8">
      <h1 className="text-2xl font-semibold tracking-tight mb-5">Projects</h1>

      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#ecece8] mb-7">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`px-4 py-1.5 rounded-full text-sm transition-colors cursor-pointer ${
            tab === 'all' ? 'bg-white text-[#141418] font-medium shadow-[0_1px_2px_rgba(0,0,0,.06)]' : 'text-[#6b6b76] hover:text-[#141418]'
          }`}
        >
          All
        </button>
        <button
          type="button"
          onClick={() => setTab('starred')}
          className={`px-4 py-1.5 rounded-full text-sm transition-colors cursor-pointer ${
            tab === 'starred' ? 'bg-white text-[#141418] font-medium shadow-[0_1px_2px_rgba(0,0,0,.06)]' : 'text-[#6b6b76] hover:text-[#141418]'
          }`}
        >
          Starred
        </button>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-20 h-20 rounded-2xl bg-[#efefeb] grid place-items-center mb-4 text-[#9a9aa4]">
            <Sparkles size={32} />
          </div>
          <p className="text-sm text-[#6b6b76] mb-4">
            {tab === 'starred' ? '暂无星标项目' : 'No projects yet'}
          </p>
          <Link href="/" className="btn btn-primary">
            <Plus size={15} /> 新建应用
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((p) => {
            const isStar = starred.includes(p.id);
            return (
              <div key={p.id} className="card p-4 flex flex-col hover:border-[#425ce1] transition-colors group">
                <div className="flex items-start gap-2.5 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-[#ecf1ff] text-[#425ce1] grid place-items-center shrink-0">
                    <Sparkles size={15} />
                  </div>
                  <Link href={`/workspace/${p.id}`} className="flex-1 min-w-0 text-sm font-medium leading-snug group-hover:text-[#425ce1] line-clamp-2">
                    {p.title}
                  </Link>
                  <button
                    type="button"
                    title={isStar ? '取消星标' : '星标'}
                    onClick={() => toggleStar(p.id)}
                    className="p-1 rounded-lg text-[#9a9aa4] hover:text-[#e2a72b] hover:bg-[#faf6ec] cursor-pointer shrink-0"
                  >
                    <Star size={15} fill={isStar ? '#e2a72b' : 'none'} className={isStar ? 'text-[#e2a72b]' : ''} />
                  </button>
                </div>

                <p className="text-[11px] text-[#9a9aa4] line-clamp-2 mb-3 flex-1">{p.prompt}</p>

                <div className="flex items-center gap-3 text-[11px] text-[#8a8a94] mb-3">
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} /> {formatDate(p.updated_at)}
                  </span>
                  {p.current_version_id && (
                    <span className="inline-flex items-center gap-1">
                      <Layers size={12} /> 已生成
                    </span>
                  )}
                  {p.published_slug && (
                    <Link
                      href={`/gallery/${p.published_slug}`}
                      className="inline-flex items-center gap-1 text-[#425ce1] hover:underline"
                      title="打开公开画廊"
                    >
                      <ExternalLink size={12} /> 已发布
                    </Link>
                  )}
                </div>

                <Link href={`/workspace/${p.id}`} className="btn !py-1.5 !text-xs w-full">
                  打开项目
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
