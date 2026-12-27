import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
// ADR-003：用 Web 标准 crypto.randomUUID，去掉 node:crypto 依赖
const randomUUID = () => globalThis.crypto.randomUUID();
import type { Store } from './store-types.ts';
import type { Project, Message, ArtifactVersion, ActivityEvent, ProjectSnapshot, Role } from '../core/types.ts';

interface DemoDB {
  projects: Project[];
  messages: Message[];
  versions: ArtifactVersion[];
  activities: ActivityEvent[];
}

const DATA_DIR = () => path.join(process.cwd(), 'demo-data');
const DATA_FILE = () => path.join(DATA_DIR(), 'db.json');
const EMPTY: DemoDB = { projects: [], messages: [], versions: [], activities: [] };

let writeQueue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

async function readDB(): Promise<DemoDB> {
  try {
    const raw = await readFile(DATA_FILE(), 'utf8');
    const parsed = JSON.parse(raw);
    return { ...EMPTY, ...parsed };
  } catch {
    return { ...EMPTY };
  }
}

async function writeDB(db: DemoDB): Promise<void> {
  await mkdir(DATA_DIR(), { recursive: true });
  await writeFile(DATA_FILE(), JSON.stringify(db, null, 2), 'utf8');
}

const now = () => new Date().toISOString();

export function createDemoStore(): Store {
  return {
    async createProject(title, prompt) {
      return withLock(async () => {
        const db = await readDB();
        const project: Project = {
          id: randomUUID(), title, prompt,
          published_slug: null, published_version_id: null, current_version_id: null,
          created_at: now(), updated_at: now(),
        };
        db.projects.unshift(project);
        await writeDB(db);
        return project;
      });
    },
    async listProjects() {
      const db = await readDB();
      return db.projects.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    async getProject(id) {
      const db = await readDB();
      return db.projects.find((p) => p.id === id) ?? null;
    },
    async getSnapshot(id) {
      const db = await readDB();
      const project = db.projects.find((p) => p.id === id);
      if (!project) return null;
      const messages = db.messages.filter((m) => m.project_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
      const ids = new Set(messages.map((m) => m.id));
      return {
        project,
        messages,
        versions: db.versions.filter((v) => v.project_id === id).sort((a, b) => a.version_no - b.version_no),
        activities: db.activities.filter((a) => ids.has(a.message_id)).sort((a, b) => a.step - b.step),
      };
    },
    async getPublishedBySlug(slug) {
      const db = await readDB();
      const project = db.projects.find((p) => p.published_slug === slug);
      if (!project) return null;
      const version = db.versions.find((v) => v.id === project.published_version_id);
      return version ? { project, version } : null;
    },
    async addMessage(projectId, role: Role, content, stage = null) {
      return withLock(async () => {
        const db = await readDB();
        const msg: Message = { id: randomUUID(), project_id: projectId, role, content, stage, created_at: now() };
        db.messages.push(msg);
        const p = db.projects.find((x) => x.id === projectId);
        if (p) p.updated_at = now();
        await writeDB(db);
        return msg;
      });
    },
    async updateMessage(id, patch) {
      return withLock(async () => {
        const db = await readDB();
        const m = db.messages.find((x) => x.id === id);
        if (!m) return;
        if (patch.content !== undefined) m.content = patch.content;
        if (patch.stage !== undefined) m.stage = patch.stage;
        await writeDB(db);
      });
    },
    async addActivity(messageId, step, label, detail = null, type = 'action', status = null) {
      return withLock(async () => {
        const db = await readDB();
        const evt: ActivityEvent = { id: randomUUID(), message_id: messageId, step, label, detail, type, status, created_at: now() };
        db.activities.push(evt);
        await writeDB(db);
        return evt;
      });
    },
    async addVersion(projectId, title, html, prompt, files = null, techStack = null) {
      return withLock(async () => {
        const db = await readDB();
        const versionNo = db.versions.filter((v) => v.project_id === projectId).reduce((m, v) => Math.max(m, v.version_no), 0) + 1;
        const version: ArtifactVersion = { id: randomUUID(), project_id: projectId, version_no: versionNo, title, html, files, tech_stack: techStack, prompt, created_at: now() };
        db.versions.push(version);
        const p = db.projects.find((x) => x.id === projectId);
        if (p) { p.current_version_id = version.id; p.updated_at = now(); }
        await writeDB(db);
        return version;
      });
    },
    async listVersions(projectId) {
      const db = await readDB();
      return db.versions.filter((v) => v.project_id === projectId).sort((a, b) => a.version_no - b.version_no);
    },
    async setCurrentVersion(projectId, versionId) {
      return withLock(async () => {
        const db = await readDB();
        const p = db.projects.find((x) => x.id === projectId);
        const v = db.versions.find((x) => x.id === versionId && x.project_id === projectId);
        if (!p || !v) return;
        p.current_version_id = versionId;
        p.updated_at = now();
        await writeDB(db);
      });
    },
    async publish(projectId, slug, versionId) {
      return withLock(async () => {
        const db = await readDB();
        const p = db.projects.find((x) => x.id === projectId);
        if (!p) return null;
        p.published_slug = slug;
        p.published_version_id = versionId;
        p.updated_at = now();
        await writeDB(db);
        return p;
      });
    },
    async unpublish(projectId) {
      return withLock(async () => {
        const db = await readDB();
        const p = db.projects.find((x) => x.id === projectId);
        if (!p) return null;
        p.published_slug = null;
        p.published_version_id = null;
        p.updated_at = now();
        await writeDB(db);
        return p;
      });
    },
    async deleteProject(id) {
      return withLock(async () => {
        const db = await readDB();
        const msgIds = new Set(db.messages.filter((m) => m.project_id === id).map((m) => m.id));
        db.projects = db.projects.filter((p) => p.id !== id);
        db.messages = db.messages.filter((m) => m.project_id !== id);
        db.versions = db.versions.filter((v) => v.project_id !== id);
        db.activities = db.activities.filter((a) => !msgIds.has(a.message_id));
        await writeDB(db);
      });
    },
  };
}
