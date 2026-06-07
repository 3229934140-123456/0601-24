import { Router, Request, Response } from 'express';
import { store } from '../store';
import { Pipeline, Stage, TriggerConfig } from '../types';
import { successResponse, errorResponse, createAuditLog } from '../utils';
import { authMiddleware, requireProjectMember, requireProjectMemberByPipelineId } from '../middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const { projectId } = req.query;
  const pipelines = store.listPipelines(projectId as string | undefined);
  res.json(successResponse(pipelines));
});

router.get('/:pipelineId', (req: Request, res: Response) => {
  const pipeline = store.findPipelineById(req.params.pipelineId);
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  res.json(successResponse(pipeline));
});

router.post('/', requireProjectMember, (req: Request, res: Response) => {
  const { projectId, name, description, trigger, stages } = req.body;
  
  if (!projectId || !name) {
    return res.status(400).json(errorResponse('projectId and name are required'));
  }
  
  const project = store.findProjectById(projectId);
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  const now = new Date().toISOString();
  const pipeline: Pipeline = {
    id: store.generateId('pipe'),
    projectId,
    name,
    description: description || '',
    trigger: trigger || { type: 'manual' },
    stages: (stages || []).map((s: any, idx: number) => ({
      id: store.generateId('stage'),
      name: s.name,
      order: idx + 1,
      steps: (s.steps || []).map((step: any) => ({
        id: store.generateId('step'),
        name: step.name,
        type: step.type,
        script: step.script,
        image: step.image,
        timeout: step.timeout,
        needsApproval: step.needsApproval,
        approvalConfig: step.approvalConfig
      }))
    })),
    variables: [],
    createdAt: now,
    updatedAt: now,
    createdBy: req.userId!,
    enabled: true
  };
  
  store.addPipeline(pipeline);
  createAuditLog('pipeline.create', req.userId!, 'pipeline', pipeline.id, {
    projectId,
    details: { name }
  });
  
  res.status(201).json(successResponse(pipeline, 'Pipeline created successfully'));
});

router.put('/:pipelineId', requireProjectMemberByPipelineId(), (req: Request, res: Response) => {
  const { name, description, trigger, stages, enabled } = req.body;
  const pipelineId = req.params.pipelineId;
  
  const pipeline = store.findPipelineById(pipelineId);
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  const updates: Partial<Pipeline> = {};
  if (name !== undefined) updates.name = name;
  if (description !== undefined) updates.description = description;
  if (trigger !== undefined) updates.trigger = trigger;
  if (enabled !== undefined) updates.enabled = enabled;
  
  if (stages) {
    updates.stages = stages.map((s: any, idx: number) => ({
      id: s.id || store.generateId('stage'),
      name: s.name,
      order: idx + 1,
      steps: (s.steps || []).map((step: any) => ({
        id: step.id || store.generateId('step'),
        name: step.name,
        type: step.type,
        script: step.script,
        image: step.image,
        timeout: step.timeout,
        needsApproval: step.needsApproval,
        approvalConfig: step.approvalConfig
      }))
    }));
  }
  
  const updated = store.updatePipeline(pipelineId, updates);
  if (!updated) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  createAuditLog('pipeline.update', req.userId!, 'pipeline', pipelineId, {
    projectId: pipeline.projectId,
    details: updates
  });
  
  res.json(successResponse(updated, 'Pipeline updated successfully'));
});

router.delete('/:pipelineId', requireProjectMemberByPipelineId(), (req: Request, res: Response) => {
  const pipelineId = req.params.pipelineId;
  const pipeline = store.findPipelineById(pipelineId);
  
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  const deleted = store.deletePipeline(pipelineId);
  if (!deleted) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  createAuditLog('pipeline.delete', req.userId!, 'pipeline', pipelineId, {
    projectId: pipeline.projectId,
    details: {}
  });
  
  res.json(successResponse(null, 'Pipeline deleted successfully'));
});

router.get('/:pipelineId/stages', (req: Request, res: Response) => {
  const pipeline = store.findPipelineById(req.params.pipelineId);
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  res.json(successResponse(pipeline.stages));
});

router.post('/:pipelineId/stages', requireProjectMemberByPipelineId(), (req: Request, res: Response) => {
  const pipelineId = req.params.pipelineId;
  const pipeline = store.findPipelineById(pipelineId);
  
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  const { name, steps } = req.body;
  const newStage: Stage = {
    id: store.generateId('stage'),
    name,
    order: pipeline.stages.length + 1,
    steps: (steps || []).map((step: any) => ({
      id: store.generateId('step'),
      name: step.name,
      type: step.type,
      script: step.script,
      image: step.image,
      timeout: step.timeout,
      needsApproval: step.needsApproval,
      approvalConfig: step.approvalConfig
    }))
  };
  
  pipeline.stages.push(newStage);
  store.updatePipeline(pipelineId, { stages: pipeline.stages });
  
  res.status(201).json(successResponse(newStage, 'Stage added successfully'));
});

router.put('/:pipelineId/stages/:stageId', requireProjectMemberByPipelineId(), (req: Request, res: Response) => {
  const { pipelineId, stageId } = req.params;
  const pipeline = store.findPipelineById(pipelineId);
  
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  const stageIdx = pipeline.stages.findIndex(s => s.id === stageId);
  if (stageIdx === -1) {
    return res.status(404).json(errorResponse('Stage not found'));
  }
  
  const { name, steps } = req.body;
  if (name !== undefined) pipeline.stages[stageIdx].name = name;
  if (steps) {
    pipeline.stages[stageIdx].steps = steps.map((step: any) => ({
      id: step.id || store.generateId('step'),
      name: step.name,
      type: step.type,
      script: step.script,
      image: step.image,
      timeout: step.timeout,
      needsApproval: step.needsApproval,
      approvalConfig: step.approvalConfig
    }));
  }
  
  store.updatePipeline(pipelineId, { stages: pipeline.stages });
  res.json(successResponse(pipeline.stages[stageIdx], 'Stage updated successfully'));
});

router.delete('/:pipelineId/stages/:stageId', requireProjectMemberByPipelineId(), (req: Request, res: Response) => {
  const { pipelineId, stageId } = req.params;
  const pipeline = store.findPipelineById(pipelineId);
  
  if (!pipeline) {
    return res.status(404).json(errorResponse('Pipeline not found'));
  }
  
  pipeline.stages = pipeline.stages.filter(s => s.id !== stageId);
  pipeline.stages.forEach((s, idx) => { s.order = idx + 1; });
  store.updatePipeline(pipelineId, { stages: pipeline.stages });
  
  res.json(successResponse(null, 'Stage deleted successfully'));
});

export const pipelineRouter = router;
