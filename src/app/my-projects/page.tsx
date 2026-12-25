import { Sidebar } from '@/components/Sidebar';
import { ProjectsClient } from '@/components/ProjectsClient';
import { getStore } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

export default async function MyProjectsPage() {
  const store = await getStore();
  const projects = await store.listProjects();
  return (
    <div className="flex min-h-screen">
      <Sidebar projects={projects} />
      <main className="flex-1 overflow-y-auto">
        <ProjectsClient projects={projects} />
      </main>
    </div>
  );
}
