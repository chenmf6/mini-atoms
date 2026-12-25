'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { injectStorageShim } from '@/lib/core/html';

// SSR 下无 layout effect，用 isomorphic 变体规避告警；
// 客户端在首次绘制前同步完成 seed 读取与 blob URL 创建，保证 iframe 只导航一次。
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * 严格沙箱预览：不给 allow-same-origin，生成物无法访问父页面 DOM；
 * 通过 localStorage 代理 shim + postMessage 将生成物数据持久化到父页面，按 namespace 隔离。
 *
 * 加载方式（关键取舍）：不用 srcdoc 属性注入，改用 blob URL 真实导航。
 * 背景：动态重挂载的 sandbox srcdoc iframe 存在 Chrome 首绘吞帧缺陷——
 * DOM 与内部文档全部就绪（readyState=complete），但合成层不产出，视觉空白；
 * 任何强制重绘（截图 / resize / DevTools）都会使其恢复，导致问题无法在
 * 程序化检查中复现。srcdoc 换成 blob 导航后走 Chrome 常规 iframe 管线，
 * 导航提交必然产生合成帧；onLoad 后再做一次强制重绘兜底。
 */
export function PreviewFrame({
  html,
  namespace,
  title = '应用预览',
  className = 'w-full h-full bg-white rounded-xl border border-[#e8e8e4]',
}: {
  html: string;
  namespace: string;
  title?: string;
  className?: string;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const storageKey = `atoms:preview:${namespace}`;
  const [seed, setSeed] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useIsoLayoutEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      setSeed(raw ? JSON.parse(raw) : {});
    } catch {
      setSeed({});
    }
    setReady(true);
  }, [storageKey, html]);

  const srcDoc = useMemo(() => injectStorageShim(html, seed, !ready), [html, seed, ready]);

  // srcDoc 定稿后创建 blob URL（客户端 paint 前完成，避免二次加载）
  useIsoLayoutEffect(() => {
    if (!ready || !srcDoc) return;
    const url = URL.createObjectURL(new Blob([srcDoc], { type: 'text/html' }));
    setBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [srcDoc, ready]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!event.data || event.data.__atoms_storage !== true) return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(event.data.data || {}));
      } catch { /* 忽略存储配额错误 */ }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [storageKey]);

  // 兜底：导航完成后强制产生一次合成提交，规避潜在的首绘吞帧
  const handleLoad = () => {
    const el = iframeRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.style.transform = 'translateZ(0.01px)';
      requestAnimationFrame(() => {
        el.style.transform = 'translateZ(0)';
      });
    });
  };

  return (
    <iframe
      ref={iframeRef}
      title={title}
      src={blobUrl ?? 'about:blank'}
      onLoad={handleLoad}
      sandbox="allow-scripts allow-forms allow-modals"
      className={className}
      style={{ transform: 'translateZ(0)' }}
    />
  );
}
