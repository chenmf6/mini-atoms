import { NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await getStore();
  const found = await store.getPublishedBySlug(slug);
  if (!found) return NextResponse.json({ error: '未找到已发布的应用' }, { status: 404 });
  return NextResponse.json({ title: found.project.title, slug, html: found.version.html, versionNo: found.version.version_no });
}
