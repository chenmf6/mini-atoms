import type {
  Project, Message, ArtifactVersion, ActivityEvent, ProjectSnapshot, Role,
  ArtifactFile, ActivityEventType, ActivityStatus,
} from '../core/types.ts';

export interface Store {
  createProject(title: string, prompt: string): Promise<Project>;
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  getSnapshot(id: string): Promise<ProjectSnapshot | null>;
  getPublishedBySlug(slug: string): Promise<{ project: Project; version: ArtifactVersion } | null>;
  addMessage(projectId: string, role: Role, content: string, stage?: string | null): Promise<Message>;
  updateMessage(id: string, patch: { content?: string; stage?: string | null }): Promise<void>;
  addActivity(
    messageId: string, step: number, label: string, detail?: string | null,
    type?: ActivityEventType, status?: ActivityStatus | null,
  ): Promise<ActivityEvent>;
  addVersion(
    projectId: string, title: string, html: string, prompt: string,
    files?: ArtifactFile[] | null, techStack?: string[] | null,
  ): Promise<ArtifactVersion>;
  listVersions(projectId: string): Promise<ArtifactVersion[]>;
  setCurrentVersion(projectId: string, versionId: string): Promise<void>;
  publish(projectId: string, slug: string, versionId: string): Promise<Project | null>;
  unpublish(projectId: string): Promise<Project | null>;
  deleteProject(id: string): Promise<void>;
}
