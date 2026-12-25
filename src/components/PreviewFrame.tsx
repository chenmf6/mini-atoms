'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { injectStorageShim } from '@/lib/core/html';

// SSR 下无 layout effect，用 isomorphic 变体规避告警；
// 客户端在首次绘制前同步完成 seed 读取，保证 iframe 的 srcdoc 只赋值一次（见下方说明）。
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * 严格沙箱预览：不给 allow-same-origin，生成物无法访问父页面 DOM；
 * 通过 localStorage 代理 shim + postMessage 将生成物数据持久化到父页面，按 namespace 隔离。
 *
 * 渲染时序要点：若首帧先以 silent 模式注入、挂载后再改为可写模式，
 * Chrome 会对 srcdoc 属性二次重载，动态重挂载的 sandbox iframe 存在首绘吞帧缺陷
 * （DOM 就绪但合成层不产出，视觉空白，需强制重绘才恢复）。
 * 因此用 useIsoLayoutEffect 在 paint 前同步注入最终内容，并给 iframe 强制独立合成层。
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

  return (
    <iframe
      ref={iframeRef}
      title={title}
      srcDoc={srcDoc}
      sandbox="allow-scripts allow-forms allow-modals"
      className={className}
      style={{ transform: 'translateZ(0)' }}
    />
  );
}
