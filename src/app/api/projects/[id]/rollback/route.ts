import { NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';

export const runtime = 'nodejs';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const versionId = String(body?.versionId || '');
  if (!versionId) return NextResponse.json({ error: 'versionId 不能为空' }, { status: 400 });
  const store = await getStore();
  const versions = await store.listVersions(id);
  if (!versions.some((v) => v.id === versionId)) {
    return NextResponse.json({ error: '版本不属于该项目' }, { status: 404 });
  }
  await store.setCurrentVersion(id, versionId);
  return NextResponse.json({ ok: true, currentVersionId: versionId });
}
