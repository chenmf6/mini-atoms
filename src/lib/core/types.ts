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

export type ArtifactFileType = 'text' | 'image';

export interface ArtifactFile {
  path: string;                 // "index.html" / "styles/main.css" / "assets/logo.png" / "README.md"
  content: string;              // 文本存源码；图片存 base64 data URL
  type: ArtifactFileType;
}

export interface ArtifactVersion {
  id: string;
  project_id: string;
  version_no: number;
  title: string;
  html: string;                 // 运行时快照（bundleFiles(files) 的输出）
  files: ArtifactFile[] | null; // 源文件集合；null 表示旧版本，仅 html 可用
  tech_stack: string[] | null;  // 供 Overview 头部标签
  prompt: string;
  created_at: string;
}

export type ActivityEventType = 'message' | 'plan' | 'command' | 'file_write' | 'done' | 'action';
export type ActivityStatus = 'pending' | 'running' | 'done';

export interface ActivityEvent {
  id: string;
  message_id: string;
  step: number;
  label: string;
  detail: string | null;
  type: ActivityEventType;
  status: ActivityStatus | null;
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
  files?: ArtifactFile[] | null;
  techStack?: string[] | null;
}
