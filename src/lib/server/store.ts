import type { Store } from './store-types.ts';
import { createDemoStore } from './store-demo.ts';
import { createSupabaseStore } from './store-supabase.ts';

const g = globalThis as unknown as { __miniAtomsStore?: Promise<Store> };

export function getStore(): Promise<Store> {
  if (!g.__miniAtomsStore) {
    g.__miniAtomsStore = (async () =>
      process.env.DATA_BACKEND === 'supabase'
        ? createSupabaseStore()
        : createDemoStore())();
  }
  return g.__miniAtomsStore;
}
