export type Role = 'user' | 'assistant';
export type GenerateMode = 'build' | 'plan';

export interface Project {
  id: string;
  title: string;
  prompt: string;
  published_slug: string | null;
  published_version_id: string | null;
  current_version_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  project_id: string;
  role: Role;
  content: string;
  stage: string | null;
  created_at: string;
}

export interface ArtifactVersion {
  id: string;
  project_id: string;
  version_no: number;
  title: string;
  html: string;
  prompt: string;
  created_at: string;
}

export interface ActivityEvent {
  id: string;
  message_id: string;
  step: number;
  label: string;
  detail: string | null;
  created_at: string;
}

export interface ProjectSnapshot {
  project: Project;
  messages: Message[];
  versions: ArtifactVersion[];
  activities: ActivityEvent[];
}

export type SSEEventName = 'plan' | 'delta' | 'version' | 'done' | 'error';

export interface SSEMessage {
  event: SSEEventName;
  data: unknown;
}

export interface PlanStep {
  step: number;
  label: string;
  detail: string;
}

export interface VersionPayload {
  versionId: string;
  versionNo: number;
  title: string;
  html: string;
}
