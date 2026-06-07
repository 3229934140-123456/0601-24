import { Router, Request, Response } from 'express';
import { store } from '../store';
import { Task, TriggerType, StageStatus, StepStatus } from '../types';
import { successResponse, errorResponse, createAuditLog } from '../utils';
import { authMiddleware, requireProjectMember, requireProjectMemberByPipelineId, requireProjectMemberByTaskId } from '../middleware';
import { executeTask } from '../services/taskExecutor';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const { projectId, pipelineId, branch, status, page = '1', pageSize = '20' } = req.query;
  
  let tasks = store.listTasks(
    projectId as string | undefined,
    pipelineId as string | undefined,
    branch as string | undefined,
    status as string | undefined
  );
  
  const total = tasks.length;
  const pageNum = parseInt(page as string, 10);
  const pageSizeNum = parseInt(pageSize as string, 10);
  const start = (pageNum - 1) * pageSizeNum;
  const end = start + pageSizeNum;
  tasks = tasks.slice(start, end);
  
  res.json({
    success: true,
    data: tasks,
    total,
    page: pageNum,
    pageSize: pageSizeNum
  });
});

router.get('/:taskId', (req: Request, res: Response) => {
  const task = store.findTaskById(req.params.taskId);
  if (!task) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  res.json(successResponse(task));
});

router.get('/:taskId/stages', (req: Request, res: Response) => {
  const task = store.findTaskById(req.params.taskId);
  if (!task) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  res.json(successResponse(task.stageStatuses));
});

router.get('/:taskId/stages/:stageId/steps', (req: Request, res: Response) => {
  const { taskId, stageId } = req.params;
  const task = store.findTaskById(taskId);
  if (!task) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  
  const stageStatus = task.stageStatuses.find(s => s.stageId === stageId);
  if (!stageStatus) {
    return res.status(404).json(errorResponse('Stage not found'));
  }
  
  res.json(successResponse(stageStatus.steps));
});

router.get('/:taskId/steps/:stepId/log', (req: Request, res: Response) => {
  const { taskId, stepId } = req.params;
  const task = store.findTaskById(taskId);
  if (!task) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  
  let stepStatus: StepStatus | undefined;
  for (const stage of task.stageStatuses) {
    stepStatus = stage.steps.find(s => s.stepId === stepId);
    if (stepStatus) break;
  }
  
  if (!stepStatus) {
    return res.status(404).json(errorResponse('Step not found'));
  }
  
  res.json(successResponse({ log: stepStatus.log || '' }));
});

router.post('/trigger', requireProjectMemberByPipelineId(), (req: Request, res: Response) => {
  const { pipelineId, branch = 'main', commitSha, commitMessage } = req.body;
  
  if (!pipelineId) {
    return res.status(400).json(errorResponse('pipelineId is required'));
  }
  
  const pipeline = store.findPipelineById(pipelineId);
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  if (!pipeline.enabled) {
    return res.status(400).json(errorResponse('Pipeline is disabled'));
  }
  
  const project = store.findProjectById(pipeline.projectId);
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  const now = new Date().toISOString();
  const stageStatuses: StageStatus[] = pipeline.stages.map(stage => ({
    stageId: stage.id,
    stageName: stage.name,
    status: 'pending',
    steps: stage.steps.map(step => ({
      stepId: step.id,
      stepName: step.name,
      status: 'pending'
    }))
  }));
  
  const task: Task = {
    id: store.generateId('task'),
    projectId: pipeline.projectId,
    pipelineId,
    pipelineName: pipeline.name,
    branch,
    commitSha,
    commitMessage,
    trigger: 'manual',
    triggeredBy: req.userId!,
    status: 'pending',
    stageStatuses,
    artifacts: [],
    createdAt: now
  };
  
  store.addTask(task);
  
  createAuditLog('task.trigger', req.userId!, 'task', task.id, {
    projectId: pipeline.projectId,
    details: { pipelineId, branch, trigger: 'manual' }
  });
  
  setImmediate(() => {
    executeTask(task.id);
  });
  
  res.status(201).json(successResponse(task, 'Task triggered successfully'));
});

router.post('/:taskId/rerun', requireProjectMemberByTaskId(), (req: Request, res: Response) => {
  const taskId = req.params.taskId;
  const originalTask = store.findTaskById(taskId);
  
  if (!originalTask) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  
  const pipeline = store.findPipelineById(originalTask.pipelineId);
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  const now = new Date().toISOString();
  const stageStatuses: StageStatus[] = pipeline.stages.map(stage => ({
    stageId: stage.id,
    stageName: stage.name,
    status: 'pending',
    steps: stage.steps.map(step => ({
      stepId: step.id,
      stepName: step.name,
      status: 'pending'
    }))
  }));
  
  const newTask: Task = {
    id: store.generateId('task'),
    projectId: originalTask.projectId,
    pipelineId: originalTask.pipelineId,
    pipelineName: originalTask.pipelineName,
    branch: originalTask.branch,
    commitSha: originalTask.commitSha,
    commitMessage: originalTask.commitMessage,
    trigger: 'manual',
    triggeredBy: req.userId!,
    status: 'pending',
    stageStatuses,
    artifacts: [],
    rerunOf: taskId,
    createdAt: now
  };
  
  store.addTask(newTask);
  
  createAuditLog('task.rerun', req.userId!, 'task', newTask.id, {
    projectId: originalTask.projectId,
    details: { originalTaskId: taskId }
  });
  
  setImmediate(() => {
    executeTask(newTask.id);
  });
  
  res.status(201).json(successResponse(newTask, 'Task rerun triggered successfully'));
});

router.post('/:taskId/cancel', requireProjectMemberByTaskId(), (req: Request, res: Response) => {
  const taskId = req.params.taskId;
  const task = store.findTaskById(taskId);
  
  if (!task) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  
  if (task.status !== 'running' && task.status !== 'pending' && task.status !== 'waiting_approval') {
    return res.status(400).json(errorResponse(`Cannot cancel task with status: ${task.status}`));
  }
  
  store.clearTaskTimeouts(taskId);
  
  const now = new Date().toISOString();
  const duration = task.startTime 
    ? new Date(now).getTime() - new Date(task.startTime).getTime()
    : undefined;
  
  const stageStatuses = task.stageStatuses.map(stage => {
    if (stage.status === 'running' || stage.status === 'pending') {
      return {
        ...stage,
        status: 'cancelled' as const,
        endTime: now,
        steps: stage.steps.map(step => {
          if (step.status === 'running' || step.status === 'pending') {
            return { ...step, status: 'cancelled' as const, endTime: now };
          }
          return step;
        })
      };
    }
    return stage;
  });
  
  store.updateTask(taskId, {
    status: 'cancelled',
    endTime: now,
    duration,
    stageStatuses
  });
  
  createAuditLog('task.cancel', req.userId!, 'task', taskId, {
    projectId: task.projectId,
    details: {}
  });
  
  res.json(successResponse(null, 'Task cancelled successfully'));
});

router.get('/history/branch/:branch', (req: Request, res: Response) => {
  const { branch } = req.params;
  const { projectId } = req.query;
  
  let tasks = store.listTasks(projectId as string | undefined);
  tasks = tasks.filter(t => t.branch === branch);
  
  res.json(successResponse(tasks));
});

export const taskRouter = router;
