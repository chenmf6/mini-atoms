'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown, ChevronRight, ExternalLink, RefreshCw, Share2, Check, MonitorUp,
  Sparkles, Layers, ListChecks, Copy,
} from 'lucide-react';
import { Composer } from './Composer';
import { Sidebar } from './Sidebar';
import { PreviewFrame } from './PreviewFrame';
import {
  ViewToolbar, OverviewPanel, CodePanel, AssetsPanel, TerminalPanel, PlannerPanel,
  type WorkspaceView,
} from './WorkspaceViews';
import { createSSEParser } from '@/lib/core/sse';
import type { Project, ProjectSnapshot, Message, ArtifactVersion, ActivityEvent, PlanStep, GenerateMode } from '@/lib/core/types';

// StrictMode 重挂载会重置组件 ref，用模块级集合按项目去重，避免自动提交重复触发。
// 仅当版本成功落库后才视为「完成」并移除，生成中断/失败不锁死项目。
const autoFiredProjects = new Set<string>();

export function WorkspaceClient({
  initial,
  projects,
  autoPrompt,
  autoMode = 'build',
}: {
  initial: ProjectSnapshot;
  projects: Project[];
  autoPrompt?: string;
  autoMode?: GenerateMode;
}) {
  const [snapshot, setSnapshot] = useState<ProjectSnapshot>(initial);
  const [streaming, setStreaming] = useState(false);
  const [liveSteps, setLiveSteps] = useState<PlanStep[]>([]);
  const [error, setError] = useState('');
  const [publishSlug, setPublishSlug] = useState<string | null>(initial.project.published_slug);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [previewKey, setPreviewKey] = useState(0);
  const [showVersions, setShowVersions] = useState(false);
  const [view, setView] = useState<WorkspaceView>('preview');
  const bottomRef = useRef<HTMLDivElement>(null);
  const streamingRef = useRef(false);

  const versions = snapshot.versions;
  const currentVersion =
    versions.find((v) => v.id === snapshot.project.current_version_id) ||
    versions[versions.length - 1] || null;
  // 生成中断（如中途刷新）会留下「有 user 请求但无版本」的孤儿项目，提供一键重新生成。
  const lastUserPrompt = [...snapshot.messages].reverse().find((m) => m.role === 'user')?.content || '';
  const canRetry = !currentVersion && !streaming && !!lastUserPrompt;

  const refresh = async () => {
    const res = await fetch(`/api/projects/${initial.project.id}`, { cache: 'no-store' });
    if (res.ok) setSnapshot(await res.json());
  };

  const generate = async (prompt: string, mode: GenerateMode) => {
    if (streaming || streamingRef.current) return;
    streamingRef.current = true;
    setStreaming(true);
    setError('');
    setLiveSteps([]);
    setSnapshot((s) => ({ ...s, messages: [...s.messages, {
      id: `tmp-${Date.now()}`, project_id: s.project.id, role: 'user', content: prompt, stage: 'request', created_at: new Date().toISOString(),
    }] }));

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: initial.project.id, prompt, mode }),
      });
      if (!res.ok || !res.body) throw new Error('生成请求失败');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const parser = createSSEParser();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const events = parser.push(decoder.decode(value, { stream: true }));
        for (const ev of events) {
          if (ev.event === 'plan') setLiveSteps((prev) => [...prev, ev.data as PlanStep]);
          else if (ev.event === 'version') {
            autoFiredProjects.delete(initial.project.id); // 版本已落库，视为完成
            await refresh();
            setPreviewKey((k) => k + 1);
          } else if (ev.event === 'error') {
            autoFiredProjects.delete(initial.project.id); // 生成失败，允许重试
            setError((ev.data as any)?.message || '生成失败');
          }
        }
      }
      await refresh();
    } catch (e: any) {
      setError(e.message || '请求失败');
    } finally {
      streamingRef.current = false;
      setStreaming(false);
      setLiveSteps([]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };

  useEffect(() => {
    const key = initial.project.id;
    // 立刻清理 URL 上的 auto 参数，避免刷新页面重复触发自动生成
    if (autoPrompt && window.location.search.includes('auto=1')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('auto');
      url.searchParams.delete('prompt');
      url.searchParams.delete('mode');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
    if (autoPrompt && !autoFiredProjects.has(key)) {
      autoFiredProjects.add(key);
      generate(autoPrompt, autoMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [snapshot.messages.length]);

  const activitiesByMessage = (msgId: string): ActivityEvent[] =>
    snapshot.activities.filter((a) => a.message_id === msgId);

  const openStandalone = () => {
    if (!currentVersion) return;
    const blob = new Blob([currentVersion.html], { type: 'text/html;charset=utf-8' });
    window.open(URL.createObjectURL(blob), '_blank', 'noopener');
  };

  const revertTo = async (version: ArtifactVersion) => {
    const res = await fetch(`/api/projects/${initial.project.id}/rollback`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionId: version.id }),
    });
    if (res.ok) {
      setSnapshot((s) => ({ ...s, project: { ...s.project, current_version_id: version.id } }));
      setPreviewKey((k) => k + 1);
      setShowVersions(false);
    }
  };

  const publish = async () => {
    const res = await fetch(`/api/projects/${initial.project.id}/publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = await res.json();
    if (res.ok) setPublishSlug(data.slug);
    else setError(data.error || '发布失败');
  };

  const copyLink = async () => {
    if (!publishSlug) return;
    const url = `${window.location.origin}/gallery/${publishSlug}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar projects={projects} activeId={initial.project.id} />
      <div className="flex-1 min-w-0 flex flex-col h-screen">
        {/* 顶部栏 */}
        <header className="h-14 shrink-0 border-b border-[#e8e8e4] bg-white px-5 flex items-center gap-3">
          <Link href="/" className="text-xs text-[#6b6b76] hover:text-[#425ce1]">Home</Link>
          <ChevronRight size={14} className="text-[#b0b0b8]" />
          <span className="text-sm font-semibold truncate max-w-[280px]">{initial.project.title}</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#ecf1ff] text-[#425ce1]">v{currentVersion?.version_no ?? 0}</span>
          <span className="flex-1" />
          <div className="relative">
            <button className="btn !py-1.5 !text-xs" onClick={() => setShowVersions((v) => !v)} disabled={!versions.length}>
              <Layers size={14} /> 版本 ({versions.length}) <ChevronDown size={13} />
            </button>
            {showVersions && (
              <div className="absolute right-0 top-9 z-20 w-64 card p-1.5 shadow-lg">
                {versions.slice().reverse().map((v) => (
                  <button
                    key={v.id}
                    onClick={() => revertTo(v)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-[#f3f3f0] flex items-center gap-2 ${v.id === currentVersion?.id ? 'text-[#425ce1] font-medium' : ''}`}
                  >
                    <span className="badge shrink-0 text-[10px] px-1.5 rounded bg-[#ecf1ff]">v{v.version_no}</span>
                    <span className="truncate">{v.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {publishSlug ? (
            <button className="btn !py-1.5 !text-xs" onClick={copyLink}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? '已复制' : '复制链接'}
            </button>
          ) : (
            <button className="btn btn-primary !py-1.5 !text-xs" onClick={publish} disabled={!currentVersion}>
              <Share2 size={14} /> 发布
            </button>
          )}
          {publishSlug && (
            <Link href={`/gallery/${publishSlug}`} target="_blank" className="btn !py-1.5 !text-xs" title="打开公开链接">
              <ExternalLink size={14} />
            </Link>
          )}
        </header>

        <div className="flex-1 min-h-0 flex">
          {/* 聊天流 */}
          <section className="w-[42%] min-w-[320px] max-w-[560px] border-r border-[#e8e8e4] flex flex-col bg-[#fafaf8]">
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {snapshot.messages.length === 0 && !streaming && (
                <div className="text-center text-sm text-[#9a9aa4] py-16">
                  <Sparkles size={26} className="mx-auto mb-3 text-[#425ce1]" />
                  描述你想构建的应用，Alex 会为你生成可交互网页
                </div>
              )}
              {snapshot.messages.map((m: Message) => {
                const acts = activitiesByMessage(m.id);
                const ver = versions.find((v) => v.id === m.stage);
                if (m.role === 'user') {
                  return (
                    <div key={m.id} className="flex justify-end">
                      <div className="bg-[#425ce1] text-white px-4 py-2.5 rounded-2xl rounded-br-sm text-sm max-w-[85%] whitespace-pre-wrap">{m.content}</div>
                    </div>
                  );
                }
                return (
                  <div key={m.id} className="flex gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-[#ecf1ff] text-[#425ce1] grid place-items-center shrink-0 text-xs font-bold">A</div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="text-[11px] text-[#8a8a94] font-medium">Alex · Engineer</div>
                      {acts.length > 0 && (
                        <div className="card !rounded-xl p-2.5">
                          <button className="flex items-center gap-2 text-xs text-[#425ce1] font-medium w-full text-left" onClick={() => setExpanded((e) => ({ ...e, [m.id]: !e[m.id] }))}>
                            {expanded[m.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <ListChecks size={14} /> Processed {acts.length} steps
                          </button>
                          {expanded[m.id] && (
                            <ol className="mt-2 space-y-1.5 pl-5 border-l border-[#e8e8e4] ml-2">
                              {acts.map((a) => (
                                <li key={a.id} className="text-xs text-[#55555f]">
                                  <div className="font-medium">{a.label}</div>
                                  {a.detail && <div className="text-[11px] text-[#9a9aa4] mt-0.5">{a.detail}</div>}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      )}
                      {ver && (
                        <div className="card !rounded-xl p-3 border-[#dbe3ff] bg-[#f6f8ff]">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#3149c9]">
                            <Layers size={14} /> {ver.title}
                          </div>
                          <button className="text-[11px] text-[#6b6b76] hover:text-[#425ce1] mt-1.5" onClick={() => revertTo(ver)}>
                            预览 / 回滚到此版本
                          </button>
                        </div>
                      )}
                      {!ver && m.content && (
                        <div className="text-xs text-[#55555f] whitespace-pre-wrap card !rounded-xl p-2.5">{m.content}</div>
                      )}
                    </div>
                  </div>
                );
              })}

              {streaming && (
                <div className="flex gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#ecf1ff] text-[#425ce1] grid place-items-center shrink-0 text-xs font-bold">M</div>
                  <div className="flex-1 card !rounded-xl p-3 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#425ce1]">
                      <span className="w-2 h-2 rounded-full bg-[#425ce1] animate-pulse" /> Mike → Alex 正在构建…
                    </div>
                    {liveSteps.map((s) => (
                      <div key={s.step} className="text-xs text-[#55555f] flex gap-2">
                        <span className="text-[#9a9aa4]">{s.step}.</span>
                        <span><strong>{s.label}</strong> <span className="text-[#9a9aa4]">— {s.detail}</span></span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {error && <div className="text-xs text-[#c9444a] bg-[#fdeeee] border border-[#f5c9c9] rounded-xl px-3 py-2">{error}</div>}
              <div ref={bottomRef} />
            </div>
            <div className="p-3 border-t border-[#e8e8e4] bg-white">
              <Composer onSubmit={generate} loading={streaming} placeholder={currentVersion ? '描述要修改的地方，例如：把主题改成绿色…' : '描述你想构建的应用…'} />
            </div>
          </section>

          {/* 多视图工作台 */}
          <section className="flex-1 min-w-0 flex flex-col bg-[#f4f4f1]">
            <ViewToolbar view={view} onChange={setView} hasVersion={!!currentVersion} />
            <div className="flex-1 min-h-0 p-3 flex flex-col">
              {view === 'preview' && (
                <>
                  <div className="h-8 shrink-0 flex items-center gap-2 text-[11px]">
                    {currentVersion && <span className="text-[#6b6b76] truncate">{currentVersion.title}</span>}
                    <span className="flex-1" />
                    <button className="btn btn-ghost !p-1.5" title="刷新预览" onClick={() => setPreviewKey((k) => k + 1)}>
                      <RefreshCw size={14} />
                    </button>
                    <button className="btn btn-ghost !p-1.5" title="新窗口打开" onClick={openStandalone} disabled={!currentVersion}>
                      <MonitorUp size={14} />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0">
                    {currentVersion ? (
                      <PreviewFrame
                        key={`${previewKey}-${currentVersion.id}`}
                        html={currentVersion.html}
                        namespace={`project-${initial.project.id}`}
                        title="应用预览"
                      />
                    ) : streaming ? (
                      <div className="h-full rounded-xl border border-[#e8e8e4] bg-white p-6 flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#425ce1]">
                          <span className="w-2 h-2 rounded-full bg-[#425ce1] animate-pulse" /> Alex 正在构建预览…
                        </div>
                        <div className="h-7 w-1/2 rounded-lg bg-[#eef0fa] animate-pulse" />
                        <div className="grid grid-cols-3 gap-3">
                          <div className="h-16 rounded-xl bg-[#f3f3f6] animate-pulse" />
                          <div className="h-16 rounded-xl bg-[#f3f3f6] animate-pulse" />
                          <div className="h-16 rounded-xl bg-[#f3f3f6] animate-pulse" />
                        </div>
                        <div className="h-11 rounded-lg bg-[#f3f3f6] animate-pulse" />
                        <div className="h-24 rounded-xl bg-[#f3f3f6] animate-pulse" />
                      </div>
                    ) : (
                      <div className="h-full grid place-items-center text-sm text-[#9a9aa4]">
                        <div className="text-center">
                          <Sparkles size={28} className="mx-auto mb-3 text-[#425ce1]" />
                          {canRetry ? (
                            <>
                              <div>生成未完成，可重新生成应用</div>
                              <button
                                className="btn btn-primary !py-1.5 !text-xs mt-4"
                                onClick={() => generate(lastUserPrompt, 'build')}
                              >
                                <RefreshCw size={13} /> 重新生成
                              </button>
                            </>
                          ) : (
                            '生成的应用将在此处实时预览'
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
              {view !== 'preview' && (
                <div className="flex-1 min-h-0">
                  {view === 'overview' && (
                    <OverviewPanel files={currentVersion?.files ?? null} techStack={currentVersion?.tech_stack ?? null} title={currentVersion?.title ?? ''} />
                  )}
                  {view === 'code' && <CodePanel files={currentVersion?.files ?? null} />}
                  {view === 'assets' && <AssetsPanel files={currentVersion?.files ?? null} />}
                  {view === 'terminal' && <TerminalPanel activities={snapshot.activities} />}
                  {view === 'planner' && <PlannerPanel activities={snapshot.activities} liveSteps={liveSteps} />}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
