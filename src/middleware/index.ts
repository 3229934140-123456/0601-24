import { Request, Response, NextFunction } from 'express';
import { ApiResponse } from '../types';
import { store } from '../store';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.error('[Error]', err.message);
  const response: ApiResponse = {
    success: false,
    error: err.message || 'Internal Server Error'
  };
  res.status(500).json(response);
}

export function notFoundHandler(req: Request, res: Response) {
  const response: ApiResponse = {
    success: false,
    error: `Route ${req.method} ${req.path} not found`
  };
  res.status(404).json(response);
}

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
  });
  next();
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      currentUser?: any;
    }
  }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const userId = req.headers['x-user-id'] as string;
  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: x-user-id header required'
    });
  }
  const user = store.findUserById(userId);
  if (!user) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: invalid user'
    });
  }
  req.userId = userId;
  req.currentUser = user;
  next();
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    if (!roles.includes(req.currentUser.role)) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: requires role ${roles.join(' or ')}`
      });
    }
    next();
  };
}

export function requireProjectMember(req: Request, res: Response, next: NextFunction) {
  const projectId = req.params.projectId || req.body.projectId;
  const userId = req.userId;
  
  if (!projectId || !userId) return next();
  
  const project = store.findProjectById(projectId);
  if (!project) {
    return res.status(404).json({ success: false, error: 'Project not found' });
  }
  
  if (req.currentUser?.role === 'admin') return next();
  
  const member = project.members.find(m => m.userId === userId);
  if (!member) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: not a project member'
    });
  }
  next();
}

export function requireProjectMemberByPipelineId(paramName: string = 'pipelineId') {
  return (req: Request, res: Response, next: NextFunction) => {
    const pipelineId = req.params[paramName] || req.body.pipelineId;
    const userId = req.userId;
    
    if (!pipelineId || !userId) return next();
    
    const pipeline = store.findPipelineById(pipelineId);
    if (!pipeline) {
      return res.status(404).json({ success: false, error: 'Pipeline not found' });
    }
    
    const project = store.findProjectById(pipeline.projectId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    
    if (req.currentUser?.role === 'admin') return next();
    
    const member = project.members.find(m => m.userId === userId);
    if (!member) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: not a project member'
      });
    }
    next();
  };
}

export function requireProjectMemberByTaskId(paramName: string = 'taskId') {
  return (req: Request, res: Response, next: NextFunction) => {
    const taskId = req.params[paramName] || req.body.taskId;
    const userId = req.userId;
    
    if (!taskId || !userId) return next();
    
    const task = store.findTaskById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Task not found' });
    }
    
    const project = store.findProjectById(task.projectId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    
    if (req.currentUser?.role === 'admin') return next();
    
    const member = project.members.find(m => m.userId === userId);
    if (!member) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: not a project member'
      });
    }
    next();
  };
}

export function requireProjectMemberByReleaseId(paramName: string = 'releaseId') {
  return (req: Request, res: Response, next: NextFunction) => {
    const releaseId = req.params[paramName] || req.body.releaseId;
    const userId = req.userId;
    
    if (!releaseId || !userId) return next();
    
    const release = store.findReleaseById(releaseId);
    if (!release) {
      return res.status(404).json({ success: false, error: 'Release not found' });
    }
    
    const project = store.findProjectById(release.projectId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    
    if (req.currentUser?.role === 'admin') return next();
    
    const member = project.members.find(m => m.userId === userId);
    if (!member) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: not a project member'
      });
    }
    next();
  };
}
