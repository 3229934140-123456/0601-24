import { Router, Request, Response } from 'express';
import { store } from '../store';
import { Project } from '../types';
import { successResponse, errorResponse, createAuditLog } from '../utils';
import { authMiddleware, requireProjectMember, requireRole } from '../middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const projects = store.listProjects();
  res.json(successResponse(projects));
});

router.get('/:projectId', requireProjectMember, (req: Request, res: Response) => {
  const project = store.findProjectById(req.params.projectId);
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  res.json(successResponse(project));
});

router.post('/', requireRole('admin', 'developer'), (req: Request, res: Response) => {
  const { name, description, repository, defaultBranch = 'main' } = req.body;
  
  if (!name) {
    return res.status(400).json(errorResponse('name is required'));
  }
  
  if (store.findProjectByName(name)) {
    return res.status(409).json(errorResponse('Project name already exists'));
  }
  
  const now = new Date().toISOString();
  const project: Project = {
    id: store.generateId('proj'),
    name,
    description: description || '',
    repository: repository || '',
    defaultBranch,
    createdAt: now,
    updatedAt: now,
    createdBy: req.userId!,
    members: [{ userId: req.userId!, role: 'owner' }]
  };
  
  store.addProject(project);
  createAuditLog('project.create', req.userId!, 'project', project.id, {
    projectId: project.id,
    details: { name }
  });
  
  res.status(201).json(successResponse(project, 'Project created successfully'));
});

router.put('/:projectId', requireProjectMember, (req: Request, res: Response) => {
  const { name, description, repository, defaultBranch } = req.body;
  const projectId = req.params.projectId;
  
  const updates: Partial<Project> = {};
  if (name !== undefined) updates.name = name;
  if (description !== undefined) updates.description = description;
  if (repository !== undefined) updates.repository = repository;
  if (defaultBranch !== undefined) updates.defaultBranch = defaultBranch;
  
  const updated = store.updateProject(projectId, updates);
  if (!updated) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  createAuditLog('project.update', req.userId!, 'project', projectId, {
    projectId,
    details: updates
  });
  
  res.json(successResponse(updated, 'Project updated successfully'));
});

router.delete('/:projectId', requireRole('admin'), (req: Request, res: Response) => {
  const projectId = req.params.projectId;
  const deleted = store.deleteProject(projectId);
  
  if (!deleted) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  createAuditLog('project.delete', req.userId!, 'project', projectId, {
    projectId,
    details: {}
  });
  
  res.json(successResponse(null, 'Project deleted successfully'));
});

router.post('/:projectId/members', requireProjectMember, (req: Request, res: Response) => {
  const { userId, role } = req.body;
  const projectId = req.params.projectId;
  
  if (!userId || !role) {
    return res.status(400).json(errorResponse('userId and role are required'));
  }
  
  const project = store.findProjectById(projectId);
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  const existingIdx = project.members.findIndex(m => m.userId === userId);
  if (existingIdx !== -1) {
    project.members[existingIdx].role = role;
  } else {
    project.members.push({ userId, role });
  }
  
  store.updateProject(projectId, { members: project.members });
  
  res.json(successResponse(project.members, 'Member updated successfully'));
});

router.delete('/:projectId/members/:userId', requireProjectMember, (req: Request, res: Response) => {
  const { projectId, userId } = req.params;
  const project = store.findProjectById(projectId);
  
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  project.members = project.members.filter(m => m.userId !== userId);
  store.updateProject(projectId, { members: project.members });
  
  res.json(successResponse(null, 'Member removed successfully'));
});

export const projectRouter = router;
