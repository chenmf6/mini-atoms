import { Sidebar } from '@/components/Sidebar';
import { HomeCreate } from '@/components/HomeCreate';
import { getStore } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const store = await getStore();
  const projects = await store.listProjects();
  return (
    <div className="flex min-h-screen">
      <Sidebar projects={projects} />
      <main className="flex-1 overflow-y-auto flex justify-center">
        <HomeCreate />
      </main>
    </div>
  );
}
