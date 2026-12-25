import { NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';
import { projectTitle } from '@/lib/core/planner';

export const runtime = 'nodejs';

export async function GET() {
  const store = await getStore();
  return NextResponse.json({ projects: await store.listProjects() });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const prompt = String(body?.prompt || '').trim();
    if (!prompt) return NextResponse.json({ error: 'prompt 不能为空' }, { status: 400 });
    const title = String(body?.title || projectTitle(prompt));
    const store = await getStore();
    const project = await store.createProject(title, prompt);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || '创建失败' }, { status: 500 });
  }
}
