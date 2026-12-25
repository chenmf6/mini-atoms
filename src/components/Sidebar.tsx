'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, FolderKanban, Sparkles, Clock, Plus } from 'lucide-react';
import type { Project } from '@/lib/core/types';

export function Sidebar({ projects = [], activeId }: { projects?: Project[]; activeId?: string }) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const isProjects = pathname === '/my-projects';

  return (
    <aside className="w-[210px] shrink-0 border-r border-[#e8e8e4] bg-[#f4f4f1] h-screen flex flex-col p-3">
      <div className="flex items-center gap-2.5 px-2 py-2 mb-4">
        <div className="w-8 h-8 rounded-lg bg-[#425ce1] text-white grid place-items-center font-bold text-sm">A</div>
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">Mini Atoms</div>
          <div className="text-[11px] text-[#8a8a94]">AI App Builder</div>
        </div>
      </div>

      <Link href="/" className={`sidebar-link ${isHome ? '!bg-[#e4e9ff] !text-[#3149c9] font-medium' : ''}`}>
        <Home size={16} /> Home
      </Link>
      <Link href="/my-projects" className={`sidebar-link mt-0.5 ${isProjects ? '!bg-[#e4e9ff] !text-[#3149c9] font-medium' : ''}`}>
        <FolderKanban size={16} /> 项目 <span className="ml-auto text-xs text-[#9a9aa4]">{projects.length}</span>
      </Link>

      <div className="px-2 mt-5 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#9a9aa4] flex items-center gap-1">
        <Clock size={12} /> Recents
      </div>
      <div className="flex-1 overflow-y-auto space-y-0.5">
        {projects.length === 0 ? (
          <p className="px-2 py-2 text-xs text-[#9a9aa4]">暂无项目，点击 Home 开始</p>
        ) : projects.slice(0, 20).map((p) => (
          <Link
            key={p.id}
            href={`/workspace/${p.id}`}
            className={`sidebar-link ${activeId === p.id ? '!bg-[#e4e9ff] !text-[#3149c9] font-medium' : ''}`}
            title={p.title}
          >
            <Sparkles size={14} className="shrink-0" />
            <span className="truncate">{p.title}</span>
          </Link>
        ))}
      </div>

      <Link href="/" className="btn btn-primary mt-3 w-full">
        <Plus size={15} /> 新建应用
      </Link>
    </aside>
  );
}
