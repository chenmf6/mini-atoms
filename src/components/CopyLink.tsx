'use client';
import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function CopyLink({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/gallery/${slug}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button className="btn !py-1.5 !text-xs" onClick={copy}>
      {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? '已复制' : 'Copy Link'}
    </button>
  );
}
