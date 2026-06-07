import { Router, Request, Response } from 'express';
import { store } from '../store';
import { successResponse, errorResponse } from '../utils';
import { authMiddleware, requireRole } from '../middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const { projectId, action, resourceType, page = '1', pageSize = '50' } = req.query;
  
  let logs = store.listAuditLogs(
    projectId as string | undefined,
    action as string | undefined,
    resourceType as string | undefined
  );
  
  const total = logs.length;
  const pageNum = parseInt(page as string, 10);
  const pageSizeNum = parseInt(pageSize as string, 10);
  const start = (pageNum - 1) * pageSizeNum;
  const end = start + pageSizeNum;
  logs = logs.slice(start, end);
  
  res.json({
    success: true,
    data: logs,
    total,
    page: pageNum,
    pageSize: pageSizeNum
  });
});

router.get('/:logId', (req: Request, res: Response) => {
  const logs = store.listAuditLogs();
  const log = logs.find(l => l.id === req.params.logId);
  if (!log) {
    return res.status(404).json(errorResponse('Audit log not found'));
  }
  res.json(successResponse(log));
});

router.get('/stats/duration-trend', (req: Request, res: Response) => {
  const { projectId, pipelineId, days = '7' } = req.query;
  const daysNum = parseInt(days as string, 10);
  
  let tasks = store.listTasks(projectId as string | undefined, pipelineId as string | undefined);
  
  const now = Date.now();
  const daysAgo = now - daysNum * 24 * 60 * 60 * 1000;
  
  tasks = tasks.filter(t => {
    const taskTime = new Date(t.createdAt).getTime();
    return taskTime >= daysAgo;
  });
  
  const dailyStats: Record<string, { count: number; totalDuration: number; avgDuration: number; successCount: number; failCount: number }> = {};
  
  for (let i = 0; i < daysNum; i++) {
    const date = new Date(now - i * 24 * 60 * 60 * 1000);
    const dateStr = date.toISOString().split('T')[0];
    dailyStats[dateStr] = { count: 0, totalDuration: 0, avgDuration: 0, successCount: 0, failCount: 0 };
  }
  
  tasks.forEach(task => {
    const dateStr = task.createdAt.split('T')[0];
    if (dailyStats[dateStr]) {
      dailyStats[dateStr].count++;
      if (task.duration) {
        dailyStats[dateStr].totalDuration += task.duration;
      }
      if (task.status === 'success') {
        dailyStats[dateStr].successCount++;
      } else if (task.status === 'failed') {
        dailyStats[dateStr].failCount++;
      }
    }
  });
  
  const trend = Object.entries(dailyStats)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      count: stats.count,
      avgDuration: stats.count > 0 ? Math.round(stats.totalDuration / stats.count) : 0,
      successCount: stats.successCount,
      failCount: stats.failCount,
      successRate: stats.count > 0 ? Math.round((stats.successCount / stats.count) * 100) : 0
    }));
  
  const overall = {
    totalTasks: tasks.length,
    successCount: tasks.filter(t => t.status === 'success').length,
    failCount: tasks.filter(t => t.status === 'failed').length,
    avgDuration: tasks.filter(t => t.duration).length > 0
      ? Math.round(tasks.filter(t => t.duration).reduce((sum, t) => sum + (t.duration || 0), 0) / tasks.filter(t => t.duration).length)
      : 0
  };
  
  res.json(successResponse({ trend, overall }));
});

router.get('/stats/summary', (req: Request, res: Response) => {
  const { projectId } = req.query;
  
  const projects = projectId 
    ? [store.findProjectById(projectId as string)].filter(Boolean) 
    : store.listProjects();
  
  const pipelines = projectId
    ? store.listPipelines(projectId as string)
    : store.listPipelines();
  
  const tasks = projectId
    ? store.listTasks(projectId as string)
    : store.listTasks();
  
  const artifacts = projectId
    ? store.listArtifacts(projectId as string)
    : store.listArtifacts();
  
  const summary = {
    projects: projects.length,
    pipelines: pipelines.length,
    tasks: {
      total: tasks.length,
      running: tasks.filter(t => t.status === 'running').length,
      pending: tasks.filter(t => t.status === 'pending').length,
      success: tasks.filter(t => t.status === 'success').length,
      failed: tasks.filter(t => t.status === 'failed').length,
      cancelled: tasks.filter(t => t.status === 'cancelled').length,
      waiting_approval: tasks.filter(t => t.status === 'waiting_approval').length
    },
    artifacts: artifacts.length,
    approvals: {
      pending: store.listApprovals(undefined, 'pending').length,
      approved: store.listApprovals(undefined, 'approved').length,
      rejected: store.listApprovals(undefined, 'rejected').length
    }
  };
  
  res.json(successResponse(summary));
});

export const auditRouter = router;
