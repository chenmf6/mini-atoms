import type { Store } from './store-types.ts';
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
  g.__miniAtomsStore = (async () => {
    if (process.env.DATA_BACKEND === 'supabase') return createSupabaseStore();
    // ADR-003：demo store 依赖 node:fs，仅在本地开发按需加载，避免进入 Workers 生产执行路径
    const { createDemoStore } = await import('./store-demo.ts');
    return createDemoStore();
  })();
  return g.__miniAtomsStore;
}
