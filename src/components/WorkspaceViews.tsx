'use client';
import { useMemo, useState } from 'react';
import {
  Eye, FileText, Code2, Image as ImageIcon, Terminal as TerminalIcon, ListTodo,
  CheckCircle2, Circle, Loader2, Search, ChevronDown, ChevronRight, File as FileIcon,
} from 'lucide-react';
import type { ActivityEvent, ArtifactFile, PlanStep } from '@/lib/core/types';
import { imageByteSize } from '@/lib/core/bundle';

export type WorkspaceView = 'preview' | 'overview' | 'code' | 'assets' | 'terminal' | 'planner';

const TABS: Array<{ id: WorkspaceView; label: string; icon: typeof Eye }> = [
  { id: 'preview', label: 'Preview', icon: Eye },
  { id: 'overview', label: 'Overview', icon: FileText },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'assets', label: 'Assets', icon: ImageIcon },
];
const MORE_TABS: Array<{ id: WorkspaceView; label: string; icon: typeof Eye }> = [
  { id: 'terminal', label: 'Terminal', icon: TerminalIcon },
  { id: 'planner', label: 'Planner', icon: ListTodo },
];

/** 顶部视图切换工具栏：4 个主视图 + More 下拉（Terminal / Planner）。 */
export function ViewToolbar({
  view, onChange, hasVersion,
}: { view: WorkspaceView; onChange: (v: WorkspaceView) => void; hasVersion: boolean }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_TABS.some((t) => t.id === view);
  return (
    <div className="h-10 shrink-0 px-3 flex items-center gap-1 border-b border-[#e8e8e4] bg-white">
      {TABS.map((t) => {
        const Icon = t.icon;
        const active = view === t.id;
        return (
          <button
            key={t.id}
            data-view={t.id}
            onClick={() => onChange(t.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition ${
              active ? 'bg-[#ecf1ff] text-[#425ce1] font-medium' : 'text-[#6b6b76] hover:bg-[#f3f3f0]'
            }`}
          >
            <Icon size={14} /> {t.label}
          </button>
        );
      })}
      <div className="relative">
        <button
          data-view="more"
          onClick={() => setMoreOpen((o) => !o)}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs transition ${
            moreActive ? 'bg-[#ecf1ff] text-[#425ce1] font-medium' : 'text-[#6b6b76] hover:bg-[#f3f3f0]'
          }`}
        >
          More <ChevronDown size={13} />
        </button>
        {moreOpen && (
          <div className="absolute left-0 top-9 z-20 w-36 card p-1.5 shadow-lg">
            {MORE_TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  data-view={t.id}
                  onClick={() => { onChange(t.id); setMoreOpen(false); }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-[#f3f3f0] flex items-center gap-2 ${
                    view === t.id ? 'text-[#425ce1] font-medium' : 'text-[#55555f]'
                  }`}
                >
                  <Icon size={14} /> {t.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <span className="flex-1" />
      {hasVersion && <span className="text-[11px] text-[#9a9aa4] truncate max-w-[160px]">多视图工作台</span>}
    </div>
  );
}

function EmptyFiles({ label = '历史版本无源文件快照' }: { label?: string }) {
  return <div className="h-full grid place-items-center text-sm text-[#9a9aa4]">{label}</div>;
}

/** Overview：技术栈标签 + 文件统计 + README.md 轻量渲染（零依赖）。 */
export function OverviewPanel({
  files, techStack, title,
}: { files: ArtifactFile[] | null; techStack: string[] | null; title: string }) {
  if (!files) return <EmptyFiles />;
  const readme = files.find((f) => f.path.toLowerCase() === 'readme.md')?.content;
  const tags = techStack?.length ? techStack : ['HTML', 'CSS', 'JavaScript'];
  return (
    <div className="h-full overflow-y-auto p-5">
      <h2 className="text-lg font-semibold text-[#141418]">{title}</h2>
      <div className="flex flex-wrap gap-1.5 mt-2">
        {tags.map((t) => <span key={t} className="badge text-[11px] px-2 py-0.5 rounded-full">{t}</span>)}
        <span className="text-[11px] text-[#9a9aa4] px-2 py-0.5">{files.length} 个文件</span>
      </div>
      <div className="card mt-4 p-4">
        <div className="text-[11px] font-semibold text-[#8a8a94] mb-2">文件结构</div>
        <div className="space-y-1">
          {files.map((f) => (
            <div key={f.path} className="flex items-center gap-2 text-xs text-[#55555f]">
              <FileIcon size={13} className="text-[#9a9aa4]" />
              <span className="font-mono">{f.path}</span>
              <span className="ml-auto text-[10px] text-[#b0b0b8]">{f.content.length} chars</span>
            </div>
          ))}
        </div>
      </div>
      {readme ? (
        <div className="card mt-4 p-4 text-xs text-[#3a3a44] leading-relaxed whitespace-pre-wrap font-mono">{readme}</div>
      ) : (
        <div className="card mt-4 p-4 text-xs text-[#9a9aa4]">该产物未包含 README.md</div>
      )}
    </div>
  );
}

interface TreeNode { name: string; path: string; children: TreeNode[]; file?: ArtifactFile }

function buildTree(files: ArtifactFile[]): TreeNode[] {
  const root: TreeNode[] = [];
  for (const f of files) {
    const parts = f.path.split('/');
    let level = root;
    let acc = '';
    for (let i = 0; i < parts.length; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      const isLeaf = i === parts.length - 1;
      let node = level.find((n) => n.name === parts[i] && !!n.file === isLeaf);
      if (!node) {
        node = { name: parts[i], path: acc, children: [] };
        level.push(node);
      }
      if (isLeaf) node.file = f;
      level = node.children;
    }
  }
  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => (!!a.file === !!b.file ? a.name.localeCompare(b.name) : a.file ? 1 : -1));
    nodes.forEach((n) => sort(n.children));
  };
  sort(root);
  return root;
}

function TreeNodes({
  nodes, depth, activePath, onSelect,
}: { nodes: TreeNode[]; depth: number; activePath: string | null; onSelect: (path: string) => void }) {
  return (
    <>
      {nodes.map((n) => {
        const isDir = !n.file;
        return <TreeItem key={n.path} node={n} depth={depth} activePath={activePath} onSelect={onSelect} isDir={isDir} />;
      })}
    </>
  );
}

function TreeItem({
  node, depth, activePath, onSelect, isDir,
}: { node: TreeNode; depth: number; activePath: string | null; onSelect: (path: string) => void; isDir: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <div>
      <button
        onClick={() => (isDir ? setOpen((o) => !o) : onSelect(node.path))}
        style={{ paddingLeft: 8 + depth * 14 }}
        className={`w-full text-left flex items-center gap-1.5 py-1.5 pr-2 rounded-md text-xs ${
          activePath === node.path ? 'bg-[#ecf1ff] text-[#425ce1] font-medium' : 'text-[#55555f] hover:bg-[#f3f3f0]'
        }`}
      >
        {isDir ? (open ? <ChevronDown size={12} /> : <ChevronRight size={12} />) : <FileIcon size={12} className="text-[#9a9aa4]" />}
        <span className="truncate font-mono">{node.name}</span>
      </button>
      {isDir && open && <TreeNodes nodes={node.children} depth={depth + 1} activePath={activePath} onSelect={onSelect} />}
    </div>
  );
}

/** Code：左侧文件树 + 搜索过滤，右侧源码只读展示。 */
export function CodePanel({ files }: { files: ArtifactFile[] | null }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const visible = useMemo(
    () => (files || []).filter((f) => f.path.toLowerCase().includes(query.trim().toLowerCase())),
    [files, query],
  );
  const tree = useMemo(() => buildTree(visible), [visible]);
  const active = visible.find((f) => f.path === selected) || visible.find((f) => f.type === 'text') || visible[0] || null;
  if (!files) return <EmptyFiles />;

  return (
    <div className="h-full flex bg-white rounded-xl border border-[#e8e8e4] overflow-hidden">
      <aside className="w-48 shrink-0 border-r border-[#e8e8e4] bg-[#fafaf8] flex flex-col">
        <div className="p-2 border-b border-[#e8e8e4] flex items-center gap-1.5">
          <Search size={13} className="text-[#9a9aa4]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files"
            className="w-full text-xs bg-transparent outline-none placeholder:text-[#b0b0b8]"
          />
        </div>
        <div className="flex-1 overflow-y-auto p-1.5">
          <TreeNodes nodes={tree} depth={0} activePath={active?.path ?? null} onSelect={setSelected} />
        </div>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        {active ? (
          <>
            <div className="h-9 shrink-0 px-3 flex items-center border-b border-[#e8e8e4] text-[11px] font-mono text-[#6b6b76]">
              {active.path}
              <span className="ml-auto text-[10px] text-[#b0b0b8]">{active.content.length} chars</span>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-[12px] leading-relaxed font-mono text-[#2b2b34] whitespace-pre-wrap break-all">
              {active.type === 'image' ? active.content : active.content}
            </pre>
          </>
        ) : (
          <div className="h-full grid place-items-center text-xs text-[#9a9aa4]">没有匹配的文件</div>
        )}
      </div>
    </div>
  );
}

/** Assets：过滤 type=image，网格缩略图 + 文件名 + 大小，点击放大。 */
export function AssetsPanel({ files }: { files: ArtifactFile[] | null }) {
  const images = (files || []).filter((f) => f.type === 'image');
  const [zoom, setZoom] = useState<ArtifactFile | null>(null);
  if (!files) return <EmptyFiles />;
  return (
    <div className="h-full overflow-y-auto p-5 relative">
      {images.length === 0 ? (
        <div className="text-center text-sm text-[#9a9aa4] pt-16">暂无资源文件</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {images.map((f) => (
            <button key={f.path} onClick={() => setZoom(f)} className="card p-3 text-left hover:border-[#425ce1] transition">
              <div className="h-24 grid place-items-center bg-[#f6f6f3] rounded-lg overflow-hidden">
                <img src={f.content} alt={f.path} className="max-h-full max-w-full object-contain" />
              </div>
              <div className="text-xs font-mono text-[#55555f] mt-2 truncate">{f.path}</div>
              <div className="text-[10px] text-[#9a9aa4]">{(imageByteSize(f.content) / 1024).toFixed(1)} KB</div>
            </button>
          ))}
        </div>
      )}
      {zoom && (
        <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-8" onClick={() => setZoom(null)}>
          <div className="card p-5 max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <div className="text-xs font-mono text-[#55555f] mb-3">{zoom.path}</div>
            <img src={zoom.content} alt={zoom.path} className="max-h-[60vh] mx-auto object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}

/** Terminal：Agent 执行伪日志（file_write / command / done），黑底等宽。 */
export function TerminalPanel({ activities }: { activities: ActivityEvent[] }) {
  const logs = activities.filter((a) => a.type === 'file_write' || a.type === 'command' || a.type === 'done');
  return (
    <div className="h-full bg-[#16171d] text-[#d6d8e0] font-mono text-xs overflow-y-auto p-4 rounded-xl border border-[#2a2c36]">
      <div className="text-[#7d9aff] mb-3">$ session 1 — alex@mini-atoms</div>
      {logs.length === 0 ? (
        <div className="text-[#6b6e7a]">等待 Agent 执行…</div>
      ) : (
        <div className="space-y-1.5">
          {logs.map((a) => (
            <div key={a.id} className="leading-relaxed">
              <span className="text-[#6b6e7a] mr-2">[{String(a.step).padStart(2, '0')}]</span>
              <span className={a.type === 'file_write' ? 'text-[#7ee2a8]' : a.type === 'command' ? 'text-[#ffd58a]' : 'text-[#7d9aff]'}>
                {a.type === 'file_write' ? 'WRITE' : a.type === 'command' ? 'BUILD' : 'DONE '}
              </span>
              <span className="ml-2">{a.label}</span>
              {a.detail && <div className="text-[#8b8f9e] pl-9 text-[11px]">{a.detail}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Planner：plan 类事件渲染为带状态的步骤列表，流式期叠加 liveSteps。 */
export function PlannerPanel({ activities, liveSteps }: { activities: ActivityEvent[]; liveSteps: PlanStep[] }) {
  const plans = activities.filter((a) => a.type === 'plan');
  const rows = plans.length
    ? plans.map((a) => ({ step: a.step, label: a.label, detail: a.detail, status: a.status || 'done' }))
    : liveSteps.map((s) => ({ step: s.step, label: s.label, detail: s.detail, status: 'running' as const }));
  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="text-sm font-semibold text-[#141418] mb-3">执行规划</div>
      {rows.length === 0 ? (
        <div className="text-sm text-[#9a9aa4] pt-10">暂无规划步骤</div>
      ) : (
        <ol className="space-y-2">
          {rows.map((r) => (
            <li key={r.step} className="card p-3 flex items-start gap-3">
              {r.status === 'done' ? (
                <CheckCircle2 size={16} className="text-[#41a35d] shrink-0 mt-0.5" />
              ) : r.status === 'running' ? (
                <Loader2 size={16} className="text-[#425ce1] shrink-0 mt-0.5 animate-spin" />
              ) : (
                <Circle size={16} className="text-[#b0b0b8] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#141418]">
                  <span className="text-[#9a9aa4] mr-2">{r.step}.</span>{r.label}
                </div>
                {r.detail && <div className="text-[11px] text-[#8a8a94] mt-1">{r.detail}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
