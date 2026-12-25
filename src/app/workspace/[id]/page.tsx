import { notFound } from 'next/navigation';
import { getStore } from '@/lib/server/store';
import { WorkspaceClient } from '@/components/WorkspaceClient';
import type { GenerateMode } from '@/lib/core/types';

export const dynamic = 'force-dynamic';

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ prompt?: string; mode?: string; auto?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const store = await getStore();
  const [snapshot, projects] = await Promise.all([store.getSnapshot(id), store.listProjects()]);
  if (!snapshot) notFound();
  return (
    <WorkspaceClient
      initial={snapshot}
      projects={projects}
      autoPrompt={sp.auto === '1' ? sp.prompt : undefined}
      autoMode={(sp.mode === 'plan' ? 'plan' : 'build') as GenerateMode}
    />
  );
}
