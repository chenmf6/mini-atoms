'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { injectStorageShim } from '@/lib/core/html';

/**
 * 严格沙箱预览：不给 allow-same-origin，生成物无法访问父页面 DOM；
 * 通过 localStorage 代理 shim + postMessage 将生成物数据持久化到父页面，按 namespace 隔离。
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

  // SSR 阶段无 window：首帧以 silent 模式挂载（禁止回传覆盖），
  // 客户端挂载后读取已持久化数据，再以可写模式重新注入。
  useEffect(() => {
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
    />
  );
}
