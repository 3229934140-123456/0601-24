import { Router, Request, Response } from 'express';
import { store } from '../store';
import { Variable } from '../types';
import { successResponse, errorResponse, createAuditLog, maskSecretValue } from '../utils';
import { authMiddleware, requireRole } from '../middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const { scope, projectId, pipelineId } = req.query;
  const variables = store.listVariables(
    scope as string | undefined,
    projectId as string | undefined,
    pipelineId as string | undefined
  );
  
  const masked = variables.map(v => ({
    ...v,
    value: v.secret ? maskSecretValue(v.value) : v.value
  }));
  
  res.json(successResponse(masked));
});

router.get('/:variableId', (req: Request, res: Response) => {
  const variable = store.findVariableById(req.params.variableId);
  if (!variable) {
    return res.status(404).json(errorResponse('Variable not found'));
  }
  
  const result = {
    ...variable,
    value: variable.secret ? maskSecretValue(variable.value) : variable.value
  };
  
  res.json(successResponse(result));
});

router.post('/', (req: Request, res: Response) => {
  const { key, value, scope = 'project', projectId, pipelineId, secret = false } = req.body;
  
  if (!key || value === undefined) {
    return res.status(400).json(errorResponse('key and value are required'));
  }
  
  if (scope === 'project' && !projectId) {
    return res.status(400).json(errorResponse('projectId is required for project scope'));
  }
  if (scope === 'pipeline' && !pipelineId) {
    return res.status(400).json(errorResponse('pipelineId is required for pipeline scope'));
  }
  
  const existing = store.findVariableByKey(key, projectId, pipelineId);
  if (existing) {
    return res.status(409).json(errorResponse('Variable with this key already exists'));
  }
  
  const now = new Date().toISOString();
  const variable: Variable = {
    id: store.generateId('var'),
    key,
    value,
    scope: scope as 'project' | 'pipeline',
    projectId,
    pipelineId,
    secret,
    createdAt: now,
    updatedAt: now
  };
  
  store.addVariable(variable);
  
  createAuditLog('variable.create', req.userId!, 'variable', variable.id, {
    projectId,
    details: { key, scope, secret }
  });
  
  const responseData = {
    ...variable,
    value: secret ? maskSecretValue(variable.value) : variable.value
  };
  
  res.status(201).json(successResponse(responseData, 'Variable created successfully'));
});

router.put('/:variableId', (req: Request, res: Response) => {
  const variableId = req.params.variableId;
  const { value, secret } = req.body;
  
  const variable = store.findVariableById(variableId);
  if (!variable) {
    return res.status(404).json(errorResponse('Variable not found'));
  }
  
  const updates: Partial<Variable> = {};
  if (value !== undefined) updates.value = value;
  if (secret !== undefined) updates.secret = secret;
  
  const updated = store.updateVariable(variableId, updates);
  
  createAuditLog('variable.update', req.userId!, 'variable', variableId, {
    projectId: variable.projectId,
    details: { secret: secret !== undefined ? secret : variable.secret }
  });
  
  const isSecret = secret !== undefined ? secret : variable.secret;
  const responseData = updated ? {
    ...updated,
    value: isSecret ? maskSecretValue(updated.value) : updated.value
  } : updated;
  
  res.json(successResponse(responseData, 'Variable updated successfully'));
});

router.delete('/:variableId', requireRole('admin', 'developer'), (req: Request, res: Response) => {
  const variableId = req.params.variableId;
  
  const variable = store.findVariableById(variableId);
  if (!variable) {
    return res.status(404).json(errorResponse('Variable not found'));
  }
  
  store.deleteVariable(variableId);
  
  createAuditLog('variable.delete', req.userId!, 'variable', variableId, {
    projectId: variable.projectId,
    details: { key: variable.key }
  });
  
  res.json(successResponse(null, 'Variable deleted successfully'));
});

export const variableRouter = router;
