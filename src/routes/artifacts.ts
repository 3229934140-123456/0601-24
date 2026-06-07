import { Router, Request, Response } from 'express';
import { store } from '../store';
import { Artifact, Release, ArtifactType } from '../types';
import { successResponse, errorResponse, createAuditLog } from '../utils';
import { authMiddleware, requireProjectMember, requireProjectMemberByTaskId, requireProjectMemberByReleaseId } from '../middleware';

const router = Router();

router.use(authMiddleware);

router.get('/artifacts', (req: Request, res: Response) => {
  const { projectId, taskId } = req.query;
  const artifacts = store.listArtifacts(
    projectId as string | undefined,
    taskId as string | undefined
  );
  res.json(successResponse(artifacts));
});

router.get('/artifacts/:artifactId', (req: Request, res: Response) => {
  const artifact = store.findArtifactById(req.params.artifactId);
  if (!artifact) {
    return res.status(404).json(errorResponse('Artifact not found'));
  }
  res.json(successResponse(artifact));
});

router.post('/artifacts', requireProjectMemberByTaskId(), (req: Request, res: Response) => {
  const { taskId, name, type, path, size, version, metadata } = req.body;
  
  if (!taskId || !name || !type || !path) {
    return res.status(400).json(errorResponse('taskId, name, type, path are required'));
  }
  
  const task = store.findTaskById(taskId);
  if (!task) {
    return res.status(404).json(errorResponse('Task not found'));
  }
  
  const artifact: Artifact = {
    id: store.generateId('art'),
    taskId,
    projectId: task.projectId,
    name,
    type: type as ArtifactType,
    size,
    path,
    version,
    metadata,
    uploadTime: new Date().toISOString()
  };
  
  store.addArtifact(artifact);
  
  const taskArtifacts = [...task.artifacts, artifact.id];
  store.updateTask(taskId, { artifacts: taskArtifacts });
  
  createAuditLog('artifact.upload', req.userId!, 'artifact', artifact.id, {
    projectId: task.projectId,
    details: { taskId, name, type }
  });
  
  res.status(201).json(successResponse(artifact, 'Artifact uploaded successfully'));
});

router.get('/releases', (req: Request, res: Response) => {
  const { projectId } = req.query;
  const releases = store.listReleases(projectId as string | undefined);
  res.json(successResponse(releases));
});

router.get('/releases/:releaseId', (req: Request, res: Response) => {
  const release = store.findReleaseById(req.params.releaseId);
  if (!release) {
    return res.status(404).json(errorResponse('Release not found'));
  }
  res.json(successResponse(release));
});

router.post('/releases', requireProjectMember, (req: Request, res: Response) => {
  const { projectId, version, name, description, artifactIds, taskId } = req.body;
  
  if (!projectId || !version || !name) {
    return res.status(400).json(errorResponse('projectId, version, name are required'));
  }
  
  const project = store.findProjectById(projectId);
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  const now = new Date().toISOString();
  const release: Release = {
    id: store.generateId('rel'),
    projectId,
    version,
    name,
    description,
    artifactIds: artifactIds || [],
    taskId,
    status: 'draft',
    createdAt: now
  };
  
  store.addRelease(release);
  
  createAuditLog('artifact.release', req.userId!, 'release', release.id, {
    projectId,
    details: { version, name }
  });
  
  res.status(201).json(successResponse(release, 'Release created successfully'));
});

router.post('/releases/:releaseId/publish', requireProjectMemberByReleaseId(), (req: Request, res: Response) => {
  const releaseId = req.params.releaseId;
  const release = store.findReleaseById(releaseId);
  
  if (!release) {
    return res.status(404).json(errorResponse('Release not found'));
  }
  
  if (release.status !== 'draft') {
    return res.status(400).json(errorResponse(`Cannot publish release with status: ${release.status}`));
  }
  
  const now = new Date().toISOString();
  const updated = store.updateRelease(releaseId, {
    status: 'released',
    releasedAt: now,
    releasedBy: req.userId
  });
  
  createAuditLog('artifact.release', req.userId!, 'release', releaseId, {
    projectId: release.projectId,
    details: { action: 'publish', version: release.version }
  });
  
  res.json(successResponse(updated, 'Release published successfully'));
});

router.post('/releases/:releaseId/rollback', requireProjectMemberByReleaseId(), (req: Request, res: Response) => {
  const releaseId = req.params.releaseId;
  const release = store.findReleaseById(releaseId);
  
  if (!release) {
    return res.status(404).json(errorResponse('Release not found'));
  }
  
  if (release.status !== 'released') {
    return res.status(400).json(errorResponse(`Cannot rollback release with status: ${release.status}`));
  }
  
  const updated = store.updateRelease(releaseId, {
    status: 'rolled_back'
  });
  
  createAuditLog('artifact.release', req.userId!, 'release', releaseId, {
    projectId: release.projectId,
    details: { action: 'rollback', version: release.version }
  });
  
  res.json(successResponse(updated, 'Release rolled back successfully'));
});

export const artifactRouter = router;
