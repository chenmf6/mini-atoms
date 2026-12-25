import { NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';
import { slugify, uniqueSlug } from '@/lib/core/slug';

export const runtime = 'nodejs';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const store = await getStore();
  if (body?.unpublish === true) {
    const project = await store.unpublish(id);
    if (!project) return NextResponse.json({ error: '项目不存在' }, { status: 404 });
    return NextResponse.json({ ok: true, slug: null, project });
  }
  const snapshot = await store.getSnapshot(id);
  if (!snapshot) return NextResponse.json({ error: '项目不存在' }, { status: 404 });

  const versions = snapshot.versions;
  const versionId = String(body?.versionId || snapshot.project.current_version_id || versions[versions.length - 1]?.id || '');
  if (!versionId || !versions.some((v) => v.id === versionId)) {
    return NextResponse.json({ error: '尚无可用版本，请先生成应用' }, { status: 400 });
  }

  const projects = await store.listProjects();
  const used = new Set(projects.filter((p) => p.id !== id).map((p) => p.published_slug).filter(Boolean));
  let slug = body?.slug ? slugify(String(body.slug)) : (snapshot.project.published_slug || uniqueSlug(snapshot.project.title));
  if (used.has(slug)) slug = uniqueSlug(slug, Math.random().toString(36).slice(2, 6));

  const project = await store.publish(id, slug, versionId);
  return NextResponse.json({ ok: true, slug, url: `/gallery/${slug}`, project });
}
