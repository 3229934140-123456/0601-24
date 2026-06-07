import { v4 as uuidv4 } from 'uuid';
import {
  Project, Pipeline, Task, Approval, Artifact, Release,
  NotificationSubscription, AuditLog, Variable, User, Stage
} from '../types';

class DataStore {
  private users: User[] = [];
  private projects: Project[] = [];
  private pipelines: Pipeline[] = [];
  private tasks: Task[] = [];
  private approvals: Approval[] = [];
  private artifacts: Artifact[] = [];
  private releases: Release[] = [];
  private subscriptions: NotificationSubscription[] = [];
  private auditLogs: AuditLog[] = [];
  private variables: Variable[] = [];
  private taskTimeouts: Map<string, NodeJS.Timeout> = new Map();
  private stageTimeouts: Map<string, NodeJS.Timeout> = new Map();
  private stepTimeouts: Map<string, NodeJS.Timeout> = new Map();

  constructor() {
    this.seedData();
  }

  private seedData() {
    const now = new Date().toISOString();
    this.users.push({
      id: 'user-1',
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin'
    });
    this.users.push({
      id: 'user-2',
      name: 'Dev User',
      email: 'dev@example.com',
      role: 'developer'
    });

    this.projects.push({
      id: 'proj-1',
      name: 'demo-web-app',
      description: '示例Web应用项目',
      repository: 'https://git.example.com/demo/web-app.git',
      defaultBranch: 'main',
      createdAt: now,
      updatedAt: now,
      createdBy: 'user-1',
      members: [
        { userId: 'user-1', role: 'owner' },
        { userId: 'user-2', role: 'developer' }
      ]
    });

    this.pipelines.push({
      id: 'pipe-1',
      projectId: 'proj-1',
      name: '构建部署流水线',
      description: '标准构建测试部署流程',
      trigger: {
        type: 'manual',
        branches: ['main', 'develop']
      },
      stages: [
        {
          id: 'stage-1',
          name: '构建',
          order: 1,
          steps: [
            { id: 'step-1', name: '安装依赖', type: 'script', script: 'npm install', image: 'node:18' },
            { id: 'step-2', name: '代码检查', type: 'script', script: 'npm run lint', image: 'node:18' }
          ]
        },
        {
          id: 'stage-2',
          name: '测试',
          order: 2,
          steps: [
            { id: 'step-3', name: '单元测试', type: 'test', script: 'npm test', image: 'node:18' },
            { id: 'step-4', name: '集成测试', type: 'test', script: 'npm run test:integrate', image: 'node:18' }
          ]
        },
        {
          id: 'stage-3',
          name: '审批',
          order: 3,
          steps: [
            { 
              id: 'step-5', 
              name: '发布审批', 
              type: 'approval',
              needsApproval: true,
              approvalConfig: {
                approvers: ['user-1'],
                minApprovals: 1,
                timeoutHours: 24
              }
            }
          ]
        },
        {
          id: 'stage-4',
          name: '部署',
          order: 4,
          steps: [
            { id: 'step-6', name: '构建镜像', type: 'build', script: 'docker build -t app .', image: 'docker:latest' },
            { id: 'step-7', name: '部署生产', type: 'deploy', script: 'kubectl apply -f deploy.yaml', image: 'bitnami/kubectl' }
          ]
        }
      ],
      variables: [],
      createdAt: now,
      updatedAt: now,
      createdBy: 'user-1',
      enabled: true
    });

    this.variables.push({
      id: 'var-1',
      key: 'NODE_ENV',
      value: 'production',
      scope: 'project',
      projectId: 'proj-1',
      secret: false,
      createdAt: now,
      updatedAt: now
    });
    this.variables.push({
      id: 'var-2',
      key: 'DB_PASSWORD',
      value: 'secret123',
      scope: 'project',
      projectId: 'proj-1',
      secret: true,
      createdAt: now,
      updatedAt: now
    });

    this.subscriptions.push({
      id: 'sub-1',
      projectId: 'proj-1',
      userId: 'user-1',
      eventTypes: ['task.failed', 'approval.pending'],
      notificationType: 'email',
      target: 'admin@example.com',
      enabled: true,
      createdAt: now
    });
  }

  generateId(prefix: string): string {
    return `${prefix}-${uuidv4().slice(0, 8)}`;
  }

  clearTaskTimeouts(taskId: string) {
    const taskTimeout = this.taskTimeouts.get(taskId);
    if (taskTimeout) {
      clearTimeout(taskTimeout);
      this.taskTimeouts.delete(taskId);
    }
  }

  setTaskTimeout(taskId: string, timeout: NodeJS.Timeout) {
    this.taskTimeouts.set(taskId, timeout);
  }

  findUserById(id: string): User | undefined {
    return this.users.find(u => u.id === id);
  }

  listUsers(): User[] {
    return [...this.users];
  }

  listProjects(): Project[] {
    return [...this.projects];
  }

  findProjectById(id: string): Project | undefined {
    return this.projects.find(p => p.id === id);
  }

  findProjectByName(name: string): Project | undefined {
    return this.projects.find(p => p.name === name);
  }

  addProject(project: Project): Project {
    this.projects.push(project);
    return project;
  }

  updateProject(id: string, updates: Partial<Project>): Project | undefined {
    const idx = this.projects.findIndex(p => p.id === id);
    if (idx === -1) return undefined;
    this.projects[idx] = { ...this.projects[idx], ...updates, updatedAt: new Date().toISOString() };
    return this.projects[idx];
  }

  deleteProject(id: string): boolean {
    const idx = this.projects.findIndex(p => p.id === id);
    if (idx === -1) return false;
    this.projects.splice(idx, 1);
    return true;
  }

  listPipelines(projectId?: string): Pipeline[] {
    let result = [...this.pipelines];
    if (projectId) {
      result = result.filter(p => p.projectId === projectId);
    }
    return result;
  }

  findPipelineById(id: string): Pipeline | undefined {
    return this.pipelines.find(p => p.id === id);
  }

  addPipeline(pipeline: Pipeline): Pipeline {
    this.pipelines.push(pipeline);
    return pipeline;
  }

  updatePipeline(id: string, updates: Partial<Pipeline>): Pipeline | undefined {
    const idx = this.pipelines.findIndex(p => p.id === id);
    if (idx === -1) return undefined;
    this.pipelines[idx] = { ...this.pipelines[idx], ...updates, updatedAt: new Date().toISOString() };
    return this.pipelines[idx];
  }

  deletePipeline(id: string): boolean {
    const idx = this.pipelines.findIndex(p => p.id === id);
    if (idx === -1) return false;
    this.pipelines.splice(idx, 1);
    return true;
  }

  listTasks(projectId?: string, pipelineId?: string, branch?: string, status?: string): Task[] {
    let result = [...this.tasks].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (projectId) result = result.filter(t => t.projectId === projectId);
    if (pipelineId) result = result.filter(t => t.pipelineId === pipelineId);
    if (branch) result = result.filter(t => t.branch === branch);
    if (status) result = result.filter(t => t.status === status);
    return result;
  }

  findTaskById(id: string): Task | undefined {
    return this.tasks.find(t => t.id === id);
  }

  addTask(task: Task): Task {
    this.tasks.push(task);
    return task;
  }

  updateTask(id: string, updates: Partial<Task>): Task | undefined {
    const idx = this.tasks.findIndex(t => t.id === id);
    if (idx === -1) return undefined;
    this.tasks[idx] = { ...this.tasks[idx], ...updates };
    return this.tasks[idx];
  }

  listApprovals(taskId?: string, status?: string): Approval[] {
    let result = [...this.approvals].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (taskId) result = result.filter(a => a.taskId === taskId);
    if (status) result = result.filter(a => a.status === status);
    return result;
  }

  findApprovalById(id: string): Approval | undefined {
    return this.approvals.find(a => a.id === id);
  }

  addApproval(approval: Approval): Approval {
    this.approvals.push(approval);
    return approval;
  }

  updateApproval(id: string, updates: Partial<Approval>): Approval | undefined {
    const idx = this.approvals.findIndex(a => a.id === id);
    if (idx === -1) return undefined;
    this.approvals[idx] = { ...this.approvals[idx], ...updates };
    return this.approvals[idx];
  }

  listArtifacts(projectId?: string, taskId?: string): Artifact[] {
    let result = [...this.artifacts].sort((a, b) => 
      new Date(b.uploadTime).getTime() - new Date(a.uploadTime).getTime()
    );
    if (projectId) result = result.filter(a => a.projectId === projectId);
    if (taskId) result = result.filter(a => a.taskId === taskId);
    return result;
  }

  findArtifactById(id: string): Artifact | undefined {
    return this.artifacts.find(a => a.id === id);
  }

  addArtifact(artifact: Artifact): Artifact {
    this.artifacts.push(artifact);
    return artifact;
  }

  listReleases(projectId?: string): Release[] {
    let result = [...this.releases].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (projectId) result = result.filter(r => r.projectId === projectId);
    return result;
  }

  findReleaseById(id: string): Release | undefined {
    return this.releases.find(r => r.id === id);
  }

  addRelease(release: Release): Release {
    this.releases.push(release);
    return release;
  }

  updateRelease(id: string, updates: Partial<Release>): Release | undefined {
    const idx = this.releases.findIndex(r => r.id === id);
    if (idx === -1) return undefined;
    this.releases[idx] = { ...this.releases[idx], ...updates };
    return this.releases[idx];
  }

  listSubscriptions(projectId?: string, userId?: string): NotificationSubscription[] {
    let result = [...this.subscriptions];
    if (projectId) result = result.filter(s => s.projectId === projectId);
    if (userId) result = result.filter(s => s.userId === userId);
    return result;
  }

  findSubscriptionById(id: string): NotificationSubscription | undefined {
    return this.subscriptions.find(s => s.id === id);
  }

  addSubscription(sub: NotificationSubscription): NotificationSubscription {
    this.subscriptions.push(sub);
    return sub;
  }

  updateSubscription(id: string, updates: Partial<NotificationSubscription>): NotificationSubscription | undefined {
    const idx = this.subscriptions.findIndex(s => s.id === id);
    if (idx === -1) return undefined;
    this.subscriptions[idx] = { ...this.subscriptions[idx], ...updates };
    return this.subscriptions[idx];
  }

  deleteSubscription(id: string): boolean {
    const idx = this.subscriptions.findIndex(s => s.id === id);
    if (idx === -1) return false;
    this.subscriptions.splice(idx, 1);
    return true;
  }

  listAuditLogs(projectId?: string, action?: string, resourceType?: string): AuditLog[] {
    let result = [...this.auditLogs].sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    if (projectId) result = result.filter(l => l.projectId === projectId);
    if (action) result = result.filter(l => l.action === action);
    if (resourceType) result = result.filter(l => l.resourceType === resourceType);
    return result;
  }

  addAuditLog(log: AuditLog): AuditLog {
    this.auditLogs.push(log);
    return log;
  }

  listVariables(scope?: string, projectId?: string, pipelineId?: string): Variable[] {
    let result = [...this.variables];
    if (scope) result = result.filter(v => v.scope === scope);
    if (projectId) result = result.filter(v => v.projectId === projectId);
    if (pipelineId) result = result.filter(v => v.pipelineId === pipelineId);
    return result;
  }

  findVariableById(id: string): Variable | undefined {
    return this.variables.find(v => v.id === id);
  }

  findVariableByKey(key: string, projectId?: string, pipelineId?: string): Variable | undefined {
    return this.variables.find(v => 
      v.key === key && 
      (projectId ? v.projectId === projectId : true) && 
      (pipelineId ? v.pipelineId === pipelineId : true)
    );
  }

  addVariable(variable: Variable): Variable {
    this.variables.push(variable);
    return variable;
  }

  updateVariable(id: string, updates: Partial<Variable>): Variable | undefined {
    const idx = this.variables.findIndex(v => v.id === id);
    if (idx === -1) return undefined;
    this.variables[idx] = { ...this.variables[idx], ...updates, updatedAt: new Date().toISOString() };
    return this.variables[idx];
  }

  deleteVariable(id: string): boolean {
    const idx = this.variables.findIndex(v => v.id === id);
    if (idx === -1) return false;
    this.variables.splice(idx, 1);
    return true;
  }
}

export const store = new DataStore();
