'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Sparkles, Star, ExternalLink, Clock, Plus, Layers, MoreHorizontal,
  GitFork, Link2, Globe, EyeOff, Trash2, Check, X, AlertTriangle,
} from 'lucide-react';
import type { Project } from '@/lib/core/types';

const STAR_KEY = 'atoms:starred-projects';

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // 非安全上下文下 clipboard API 不可用，回退到 execCommand
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } finally { document.body.removeChild(ta); }
  }
}

export function ProjectsClient({ projects: initialProjects }: { projects: Project[] }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [tab, setTab] = useState<'all' | 'starred'>('all');
  const [starred, setStarred] = useState<string[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STAR_KEY);
      setStarred(raw ? JSON.parse(raw) : []);
    } catch {
      setStarred([]);
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const toggleStar = (id: string) => {
    setStarred((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { window.localStorage.setItem(STAR_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const closeMenu = () => setMenuId(null);

  const openInBrowser = (p: Project) => {
    if (!p.published_slug) return;
    window.open(`/gallery/${p.published_slug}`, '_blank', 'noopener,noreferrer');
    closeMenu();
  };

  const remix = async (p: Project) => {
    closeMenu();
    setBusyId(p.id);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: p.prompt, title: `${p.title} (Remix)` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建复刻项目失败');
      router.push(`/workspace/${data.project.id}?auto=1&prompt=${encodeURIComponent(p.prompt)}&mode=build`);
    } catch (e: any) {
      setToast(e?.message || '复刻失败');
      setBusyId(null);
    }
  };

  const copyLink = async (p: Project) => {
    closeMenu();
    const url = p.published_slug
      ? `${window.location.origin}/gallery/${p.published_slug}`
      : `${window.location.origin}/workspace/${p.id}`;
    await copyText(url);
    setToast(p.published_slug ? '已复制公开链接' : '已复制项目链接');
  };

  const togglePublish = async (p: Project) => {
    closeMenu();
    setBusyId(p.id);
    const publishing = !p.published_slug;
    try {
      const res = await fetch(`/api/projects/${p.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(publishing ? {} : { unpublish: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (publishing ? '发布失败' : '取消发布失败'));
      const updated: Project = data.project;
      setProjects((prev) => prev.map((x) => (x.id === p.id ? { ...x, published_slug: updated.published_slug, published_version_id: updated.published_version_id } : x)));
      setToast(publishing ? '已发布到画廊' : '已取消发布');
    } catch (e: any) {
      setToast(e?.message || '操作失败');
    } finally {
      setBusyId(null);
    }
  };

  const deleteProject = async (p: Project) => {
    setBusyId(p.id);
    try {
      const res = await fetch(`/api/projects/${p.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('删除失败');
      setProjects((prev) => prev.filter((x) => x.id !== p.id));
      setStarred((prev) => {
        const next = prev.filter((x) => x !== p.id);
        try { window.localStorage.setItem(STAR_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
      setConfirmDelete(null);
      setToast('已删除项目');
      // Sidebar 的 recents 来自服务端组件快照，触发 router.refresh() 让其同步最新列表
      router.refresh();
    } catch (e: any) {
      setToast(e?.message || '删除失败');
    } finally {
      setBusyId(null);
    }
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
            const isPublished = !!p.published_slug;
            const isMenuOpen = menuId === p.id;
            const busy = busyId === p.id;
            return (
              <div key={p.id} className="card p-4 flex flex-col hover:border-[#425ce1] transition-colors group relative">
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
                  <button
                    type="button"
                    data-card-menu-trigger={p.id}
                    title="更多操作"
                    aria-label="更多操作"
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    onClick={() => setMenuId(isMenuOpen ? null : p.id)}
                    className={`p-1 rounded-lg text-[#9a9aa4] hover:text-[#141418] hover:bg-[#f3f3f0] cursor-pointer shrink-0 ${isMenuOpen ? 'relative z-30' : ''}`}
                  >
                    <MoreHorizontal size={16} />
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
                  {isPublished && (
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
                  {busy ? '处理中…' : '打开项目'}
                </Link>

                {isMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={closeMenu} />
                    <div
                      role="menu"
                      data-card-menu={p.id}
                      className="absolute right-2 top-9 z-30 w-44 py-1 rounded-xl bg-white border border-[#e8e8e4] shadow-[0_8px_24px_rgba(20,20,24,.12)] text-xs"
                    >
                      <button
                        type="button" role="menuitem" disabled={!isPublished}
                        onClick={() => openInBrowser(p)}
                        className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[#2b2b33] hover:bg-[#f5f5f2] disabled:text-[#b8b8c0] disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ExternalLink size={14} /> Open in Browser
                      </button>
                      <button
                        type="button" role="menuitem"
                        onClick={() => remix(p)}
                        className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[#2b2b33] hover:bg-[#f5f5f2] cursor-pointer"
                      >
                        <GitFork size={14} /> Remix
                      </button>
                      <button
                        type="button" role="menuitem"
                        onClick={() => copyLink(p)}
                        className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[#2b2b33] hover:bg-[#f5f5f2] cursor-pointer"
                      >
                        <Link2 size={14} /> Copy Link
                      </button>
                      <div className="my-1 border-t border-[#eeeeea]" />
                      <button
                        type="button" role="menuitem" disabled={!p.current_version_id}
                        onClick={() => togglePublish(p)}
                        className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[#2b2b33] hover:bg-[#f5f5f2] disabled:text-[#b8b8c0] disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isPublished ? <><EyeOff size={14} /> Unpublish</> : <><Globe size={14} /> Publish</>}
                      </button>
                      <button
                        type="button" role="menuitem"
                        onClick={() => { closeMenu(); setConfirmDelete(p); }}
                        className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[#d64545] hover:bg-[#fdf2f2] cursor-pointer"
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/30 px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-9 h-9 rounded-full bg-[#fdf2f2] text-[#d64545] grid place-items-center shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#141418]">删除项目</h2>
                <p className="text-xs text-[#6b6b76] mt-1 leading-relaxed">
                  确定删除「{confirmDelete.title}」吗？其消息、版本与活动记录将一并删除，不可恢复。
                </p>
              </div>
              <button type="button" onClick={() => setConfirmDelete(null)} className="p-1 text-[#9a9aa4] hover:text-[#141418] cursor-pointer">
                <X size={15} />
              </button>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => setConfirmDelete(null)} className="btn !py-1.5 !text-xs">取消</button>
              <button
                type="button"
                onClick={() => deleteProject(confirmDelete)}
                className="!py-1.5 !text-xs px-3 rounded-lg bg-[#d64545] text-white hover:bg-[#c23b3b] transition-colors cursor-pointer"
              >
                删除项目
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#141418] text-white text-xs shadow-lg">
          <Check size={14} /> {toast}
        </div>
      )}
    </div>
  );
}
