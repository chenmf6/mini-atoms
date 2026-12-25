import type { Store } from './store-types.ts';
import { createDemoStore } from './store-demo.ts';
import { createSupabaseStore } from './store-supabase.ts';

const g = globalThis as unknown as { __miniAtomsStore?: Promise<Store> };

// HMR 后 globalThis 上可能残留旧 Store 实例（缺少新增方法），用方法指纹校验并在失配时重建。
const STORE_METHODS: (keyof Store)[] = [
  'createProject', 'listProjects', 'getProject', 'getSnapshot', 'getPublishedBySlug',
  'addMessage', 'updateMessage', 'addActivity', 'addVersion', 'listVersions',
  'setCurrentVersion', 'publish', 'unpublish', 'deleteProject',
];

export async function getStore(): Promise<Store> {
  if (g.__miniAtomsStore) {
    const cached = await g.__miniAtomsStore;
    if (STORE_METHODS.every((m) => typeof cached[m] === 'function')) return cached;
  }
  g.__miniAtomsStore = (async () =>
    process.env.DATA_BACKEND === 'supabase'
      ? createSupabaseStore()
      : createDemoStore())();
  return g.__miniAtomsStore;
}
