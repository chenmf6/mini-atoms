import { NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getStore();
  const snapshot = await store.getSnapshot(id);
  if (!snapshot) return NextResponse.json({ error: '项目不存在' }, { status: 404 });
  return NextResponse.json(snapshot);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getStore();
  await store.deleteProject(id);
  return NextResponse.json({ ok: true });
}
