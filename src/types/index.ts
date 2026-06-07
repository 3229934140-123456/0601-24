export type TaskStatus = 'pending' | 'running' | 'success' | 'failed' | 'cancelled' | 'waiting_approval';

export type TriggerType = 'manual' | 'push' | 'schedule' | 'webhook';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ArtifactType = 'docker_image' | 'npm_package' | 'binary' | 'file';

export type NotificationType = 'email' | 'webhook' | 'sms';

export type AuditAction = 
  | 'project.create' | 'project.update' | 'project.delete'
  | 'pipeline.create' | 'pipeline.update' | 'pipeline.delete'
  | 'task.trigger' | 'task.cancel' | 'task.rerun'
  | 'approval.submit' | 'approval.approve' | 'approval.reject'
  | 'artifact.upload' | 'artifact.release'
  | 'notification.subscribe' | 'notification.unsubscribe'
  | 'variable.create' | 'variable.update' | 'variable.delete';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'developer' | 'viewer';
}

export interface Project {
  id: string;
  name: string;
  description: string;
  repository: string;
  defaultBranch: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  members: ProjectMember[];
}

export interface ProjectMember {
  userId: string;
  role: 'owner' | 'maintainer' | 'developer' | 'reporter';
}

export interface Pipeline {
  id: string;
  projectId: string;
  name: string;
  description: string;
  trigger: TriggerConfig;
  stages: Stage[];
  variables: Variable[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  enabled: boolean;
}

export interface TriggerConfig {
  type: TriggerType;
  branches?: string[];
  schedule?: string;
  webhookToken?: string;
}

export interface Stage {
  id: string;
  name: string;
  steps: Step[];
  order: number;
}

export interface Step {
  id: string;
  name: string;
  type: 'build' | 'test' | 'deploy' | 'script' | 'approval';
  script?: string;
  image?: string;
  timeout?: number;
  needsApproval?: boolean;
  approvalConfig?: ApprovalStepConfig;
}

export interface ApprovalStepConfig {
  approvers: string[];
  minApprovals: number;
  timeoutHours?: number;
}

export interface Task {
  id: string;
  projectId: string;
  pipelineId: string;
  pipelineName: string;
  branch: string;
  commitSha?: string;
  commitMessage?: string;
  trigger: TriggerType;
  triggeredBy: string;
  status: TaskStatus;
  stageStatuses: StageStatus[];
  startTime?: string;
  endTime?: string;
  duration?: number;
  artifacts: string[];
  rerunOf?: string;
  createdAt: string;
}

export interface StageStatus {
  stageId: string;
  stageName: string;
  status: TaskStatus;
  steps: StepStatus[];
  startTime?: string;
  endTime?: string;
  duration?: number;
}

export interface StepStatus {
  stepId: string;
  stepName: string;
  status: TaskStatus;
  log?: string;
  startTime?: string;
  endTime?: string;
  duration?: number;
}

export interface Approval {
  id: string;
  taskId: string;
  stageId: string;
  stepId: string;
  title: string;
  description?: string;
  status: ApprovalStatus;
  approvers: string[];
  approvedBy: string[];
  minApprovals: number;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  comment?: string;
}

export interface Artifact {
  id: string;
  taskId: string;
  projectId: string;
  name: string;
  type: ArtifactType;
  size?: number;
  path: string;
  version?: string;
  metadata?: Record<string, string>;
  uploadTime: string;
}

export interface Release {
  id: string;
  projectId: string;
  version: string;
  name: string;
  description?: string;
  artifactIds: string[];
  taskId?: string;
  status: 'draft' | 'released' | 'rolled_back';
  releasedAt?: string;
  releasedBy?: string;
  createdAt: string;
}

export interface NotificationSubscription {
  id: string;
  projectId: string;
  userId: string;
  eventTypes: string[];
  notificationType: NotificationType;
  target: string;
  enabled: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: AuditAction;
  userId: string;
  projectId?: string;
  resourceType: string;
  resourceId: string;
  timestamp: string;
  details?: Record<string, any>;
  ipAddress?: string;
}

export interface Variable {
  id: string;
  key: string;
  value: string;
  scope: 'project' | 'pipeline';
  projectId?: string;
  pipelineId?: string;
  secret: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  total?: number;
  page?: number;
  pageSize?: number;
}
