const http = require('http');

function makeRequest(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'user-1',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('========== CI Platform API Tests ==========\n');

  console.log('1. GET / - API Info');
  const root = await makeRequest('GET', '/');
  console.log('   Status:', root.status);
  console.log('   Name:', root.body.data?.name);
  console.log();

  console.log('2. GET /api/status - Service Status');
  const status = await makeRequest('GET', '/api/status');
  console.log('   Status:', status.status);
  console.log('   Projects:', status.body.data?.stats?.projects);
  console.log('   Pipelines:', status.body.data?.stats?.pipelines);
  console.log('   Tasks:', status.body.data?.stats?.tasks?.total);
  console.log();

  console.log('3. GET /api/projects - List Projects');
  const projects = await makeRequest('GET', '/api/projects');
  console.log('   Status:', projects.status);
  console.log('   Count:', projects.body.data?.length);
  if (projects.body.data?.length > 0) {
    console.log('   First project:', projects.body.data[0].name);
  }
  console.log();

  console.log('4. GET /api/pipelines - List Pipelines');
  const pipelines = await makeRequest('GET', '/api/pipelines');
  console.log('   Status:', pipelines.status);
  console.log('   Count:', pipelines.body.data?.length);
  if (pipelines.body.data?.length > 0) {
    console.log('   First pipeline:', pipelines.body.data[0].name);
    console.log('   Stages:', pipelines.body.data[0].stages?.length);
  }
  console.log();

  console.log('5. POST /api/tasks/trigger - Trigger Task');
  const trigger = await makeRequest('POST', '/api/tasks/trigger', {}, {
    pipelineId: 'pipe-1',
    branch: 'main',
    commitMessage: 'Test commit'
  });
  console.log('   Status:', trigger.status);
  console.log('   Task ID:', trigger.body.data?.id);
  console.log('   Status:', trigger.body.data?.status);
  const taskId = trigger.body.data?.id;
  console.log();

  if (taskId) {
    await new Promise(r => setTimeout(r, 3000));
    
    console.log('6. GET /api/tasks/:id - Task Details');
    const task = await makeRequest('GET', `/api/tasks/${taskId}`);
    console.log('   Status:', task.status);
    console.log('   Task status:', task.body.data?.status);
    console.log('   Stage count:', task.body.data?.stageStatuses?.length);
    console.log();

    console.log('7. GET /api/tasks/:id/stages - Stage Statuses');
    const stages = await makeRequest('GET', `/api/tasks/${taskId}/stages`);
    console.log('   Status:', stages.status);
    if (stages.body.data?.length > 0) {
      stages.body.data.forEach((s, i) => {
        console.log(`   Stage ${i + 1}: ${s.stageName} - ${s.status}`);
      });
    }
    console.log();
  }

  console.log('8. GET /api/approvals - List Approvals');
  const approvals = await makeRequest('GET', '/api/approvals');
  console.log('   Status:', approvals.status);
  console.log('   Count:', approvals.body.data?.length);
  console.log();

  console.log('9. GET /api/artifacts/artifacts - List Artifacts');
  const artifacts = await makeRequest('GET', '/api/artifacts/artifacts');
  console.log('   Status:', artifacts.status);
  console.log('   Count:', artifacts.body.data?.length);
  console.log();

  console.log('10. GET /api/variables - List Variables');
  const variables = await makeRequest('GET', '/api/variables');
  console.log('   Status:', variables.status);
  console.log('   Count:', variables.body.data?.length);
  if (variables.body.data?.length > 0) {
    variables.body.data.forEach(v => {
      console.log(`   ${v.key}: ${v.value} (secret: ${v.secret})`);
    });
  }
  console.log();

  console.log('11. GET /api/notifications - List Subscriptions');
  const notifs = await makeRequest('GET', '/api/notifications');
  console.log('   Status:', notifs.status);
  console.log('   Count:', notifs.body.data?.length);
  console.log();

  console.log('12. GET /api/audit/stats/summary - Stats Summary');
  const summary = await makeRequest('GET', '/api/audit/stats/summary');
  console.log('   Status:', summary.status);
  console.log('   Projects:', summary.body.data?.projects);
  console.log('   Tasks running:', summary.body.data?.tasks?.running);
  console.log();

  console.log('13. GET /api/tasks/history/branch/main - Branch History');
  const history = await makeRequest('GET', '/api/tasks/history/branch/main');
  console.log('   Status:', history.status);
  console.log('   Count:', history.body.data?.length);
  console.log();

  console.log('14. POST /api/projects - Create Project');
  const newProject = await makeRequest('POST', '/api/projects', {}, {
    name: 'test-project-' + Date.now(),
    description: 'Test project from API',
    repository: 'https://git.example.com/test/test.git'
  });
  console.log('   Status:', newProject.status);
  console.log('   Project ID:', newProject.body.data?.id);
  console.log('   Project name:', newProject.body.data?.name);
  console.log();

  console.log('========== All Tests Completed ==========');
}

runTests().catch(console.error);
