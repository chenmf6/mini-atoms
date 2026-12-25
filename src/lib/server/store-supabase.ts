import type { Store } from './store-types.ts';
import type { Project, Message, ArtifactVersion, ActivityEvent, ProjectSnapshot, Role } from '../core/types.ts';

type Db = any;

/** 动态构造，避免 DEMO 模式下加载 supabase-js。 */
export async function createSupabaseStore(): Promise<Store> {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  // ADR-001：不使用 secret key，仅接受 publishable / anon key，权限由数据库 RLS 策略约束。
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('DATA_BACKEND=supabase 需要 SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL 与 SUPABASE_PUBLISHABLE_KEY（或 *_ANON_KEY）');
  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(url, key, { auth: { persistSession: false } });

  const one = async <T>(p: PromiseLike<{ data: any; error: any }>): Promise<T> => {
    const { data, error } = await p;
    if (error) throw new Error(`Supabase: ${error.message}`);
    return data as T;
  };

  const getProject = (id: string): Promise<Project | null> =>
    one<Project | null>(db.from('projects').select('*').eq('id', id).maybeSingle());

  return {
    async createProject(title, prompt): Promise<Project> {
      return one<Project>(db.from('projects').insert({ title, prompt }).select().single());
    },
    async listProjects(): Promise<Project[]> {
      return one<Project[]>(db.from('projects').select('*').order('updated_at', { ascending: false }));
    },
    getProject,
    async getSnapshot(id): Promise<ProjectSnapshot | null> {
      const project = await getProject(id);
      if (!project) return null;
      const [messages, versions] = await Promise.all([
        one<Message[]>(db.from('messages').select('*').eq('project_id', id).order('created_at', { ascending: true })),
        one<ArtifactVersion[]>(db.from('artifact_versions').select('*').eq('project_id', id).order('version_no', { ascending: true })),
      ]);
      const activities = messages.length
        ? await one<ActivityEvent[]>(db.from('activity_events').select('*').in('message_id', messages.map((m) => m.id)).order('step', { ascending: true }))
        : [];
      return { project, messages, versions, activities };
    },
    async getPublishedBySlug(slug): Promise<{ project: Project; version: ArtifactVersion } | null> {
      const project = await one<Project | null>(db.from('projects').select('*').eq('published_slug', slug).maybeSingle());
      if (!project || !project.published_version_id) return null;
      const version = await one<ArtifactVersion | null>(db.from('artifact_versions').select('*').eq('id', project.published_version_id).maybeSingle());
      return version ? { project, version } : null;
    },
    async addMessage(projectId, role: Role, content, stage = null): Promise<Message> {
      return one<Message>(db.from('messages').insert({ project_id: projectId, role, content, stage }).select().single());
    },
    async updateMessage(id, patch): Promise<void> {
      await one(db.from('messages').update(patch).eq('id', id).select().single());
    },
    async addActivity(messageId, step, label, detail = null, type = 'action', status = null): Promise<ActivityEvent> {
      return one<ActivityEvent>(db.from('activity_events').insert({ message_id: messageId, step, label, detail, type, status }).select().single());
    },
    async addVersion(projectId, title, html, prompt, files = null, techStack = null): Promise<ArtifactVersion> {
      const versions = await one<ArtifactVersion[]>(db.from('artifact_versions').select('version_no').eq('project_id', projectId));
      const versionNo = versions.reduce((m, v) => Math.max(m, v.version_no), 0) + 1;
      const version = await one<ArtifactVersion>(db.from('artifact_versions').insert({ project_id: projectId, version_no: versionNo, title, html, files, tech_stack: techStack, prompt }).select().single());
      await db.from('projects').update({ current_version_id: version.id, updated_at: new Date().toISOString() }).eq('id', projectId);
      return version;
    },
    async listVersions(projectId): Promise<ArtifactVersion[]> {
      return one<ArtifactVersion[]>(db.from('artifact_versions').select('*').eq('project_id', projectId).order('version_no', { ascending: true }));
    },
    async setCurrentVersion(projectId, versionId): Promise<void> {
      await one(db.from('projects').update({ current_version_id: versionId, updated_at: new Date().toISOString() }).eq('id', projectId).select().single());
    },
    async publish(projectId, slug, versionId): Promise<Project | null> {
      return one<Project | null>(db.from('projects').update({ published_slug: slug, published_version_id: versionId, updated_at: new Date().toISOString() }).eq('id', projectId).select().single());
    },
    async unpublish(projectId): Promise<Project | null> {
      return one<Project | null>(db.from('projects').update({ published_slug: null, published_version_id: null, updated_at: new Date().toISOString() }).eq('id', projectId).select().single());
    },
    async deleteProject(id): Promise<void> {
      await one(db.from('projects').delete().eq('id', id).select().single());
    },
  };
}
