import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore } from '@/lib/server/store';
import { CopyLink } from '@/components/CopyLink';

export const dynamic = 'force-dynamic';

export default async function GalleryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await getStore();
  const found = await store.getPublishedBySlug(slug);
  if (!found) notFound();
  return (
    <div className="h-screen flex flex-col">
      <header className="h-14 shrink-0 border-b border-[#e8e8e4] bg-white px-5 flex items-center gap-3">
        <div className="w-7 h-7 rounded-lg bg-[#425ce1] text-white grid place-items-center font-bold text-xs">A</div>
        <span className="text-sm font-semibold truncate">{found.project.title}</span>
        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#ecf1ff] text-[#425ce1]">v{found.version.version_no}</span>
        <span className="flex-1" />
        <CopyLink slug={slug} />
        <Link href="/" className="btn !py-1.5 !text-xs">自己构建一个</Link>
      </header>
      <main className="flex-1 p-3 bg-[#f4f4f1]">
        <iframe
          title={found.project.title}
          srcDoc={found.version.html}
          sandbox="allow-scripts allow-forms allow-modals"
          className="w-full h-full bg-white rounded-xl border border-[#e8e8e4]"
        />
      </main>
    </div>
  );
}
