import express from 'express';
import { requestLogger, errorHandler, notFoundHandler } from './middleware';
import { projectRouter } from './routes/projects';
import { pipelineRouter } from './routes/pipelines';
import { taskRouter } from './routes/tasks';
import { approvalRouter } from './routes/approvals';
import { artifactRouter } from './routes/artifacts';
import { notificationRouter } from './routes/notifications';
import { auditRouter } from './routes/audit';
import { variableRouter } from './routes/variables';
import { store } from './store';
import { successResponse } from './utils';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.get('/', (req, res) => {
  res.json(successResponse({
    name: 'CI Platform Backend',
    version: '1.0.0',
    description: '持续集成平台后端服务',
    endpoints: {
      projects: '/api/projects',
      pipelines: '/api/pipelines',
      tasks: '/api/tasks',
      approvals: '/api/approvals',
      artifacts: '/api/artifacts',
      releases: '/api/artifacts/releases',
      notifications: '/api/notifications',
      audit: '/api/audit',
      variables: '/api/variables',
      status: '/api/status'
    },
    auth: 'Use x-user-id header for authentication. Test users: user-1 (admin), user-2 (developer)'
  }));
});

app.get('/api/status', (req, res) => {
  const projects = store.listProjects();
  const pipelines = store.listPipelines();
  const tasks = store.listTasks();
  
  const status = {
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    stats: {
      projects: projects.length,
      pipelines: pipelines.length,
      tasks: {
        total: tasks.length,
        running: tasks.filter(t => t.status === 'running').length,
        pending: tasks.filter(t => t.status === 'pending').length,
        success: tasks.filter(t => t.status === 'success').length,
        failed: tasks.filter(t => t.status === 'failed').length
      }
    }
  };
  
  res.json(successResponse(status));
});

app.use('/api/projects', projectRouter);
app.use('/api/pipelines', pipelineRouter);
app.use('/api/tasks', taskRouter);
app.use('/api/approvals', approvalRouter);
app.use('/api/artifacts', artifactRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/audit', auditRouter);
app.use('/api/variables', variableRouter);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║     CI Platform Backend Service                           ║
║     持续集成平台后端服务                                   ║
╠═══════════════════════════════════════════════════════════╣
║  Server running on http://localhost:${PORT}                 ║
║                                                           ║
║  API Endpoints:                                           ║
║    GET    /                                               ║
║    GET    /api/status                                     ║
║                                                           ║
║  Projects:                                                ║
║    GET    /api/projects                                   ║
║    GET    /api/projects/:id                               ║
║    POST   /api/projects                                   ║
║    PUT    /api/projects/:id                               ║
║    DELETE /api/projects/:id                               ║
║                                                           ║
║  Pipelines:                                               ║
║    GET    /api/pipelines                                  ║
║    GET    /api/pipelines/:id                              ║
║    POST   /api/pipelines                                  ║
║    PUT    /api/pipelines/:id                              ║
║    DELETE /api/pipelines/:id                              ║
║    GET    /api/pipelines/:id/stages                       ║
║    POST   /api/pipelines/:id/stages                       ║
║                                                           ║
║  Tasks:                                                   ║
║    GET    /api/tasks                                      ║
║    GET    /api/tasks/:id                                  ║
║    POST   /api/tasks/trigger                              ║
║    POST   /api/tasks/:id/rerun                            ║
║    POST   /api/tasks/:id/cancel                           ║
║    GET    /api/tasks/:id/stages                           ║
║    GET    /api/tasks/history/branch/:branch               ║
║                                                           ║
║  Approvals:                                               ║
║    GET    /api/approvals                                  ║
║    GET    /api/approvals/:id                              ║
║    POST   /api/approvals/:id/approve                      ║
║    POST   /api/approvals/:id/reject                       ║
║                                                           ║
║  Artifacts & Releases:                                    ║
║    GET    /api/artifacts/artifacts                        ║
║    POST   /api/artifacts/artifacts                        ║
║    GET    /api/artifacts/releases                         ║
║    POST   /api/artifacts/releases                         ║
║    POST   /api/artifacts/releases/:id/publish             ║
║    POST   /api/artifacts/releases/:id/rollback            ║
║                                                           ║
║  Notifications:                                           ║
║    GET    /api/notifications                              ║
║    POST   /api/notifications                              ║
║    PUT    /api/notifications/:id                          ║
║    DELETE /api/notifications/:id                          ║
║                                                           ║
║  Audit & Stats:                                           ║
║    GET    /api/audit                                      ║
║    GET    /api/audit/stats/duration-trend                 ║
║    GET    /api/audit/stats/summary                        ║
║                                                           ║
║  Variables:                                               ║
║    GET    /api/variables                                  ║
║    POST   /api/variables                                  ║
║    PUT    /api/variables/:id                              ║
║    DELETE /api/variables/:id                              ║
║                                                           ║
║  Auth: x-user-id header (user-1=admin, user-2=developer)  ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

export default app;
