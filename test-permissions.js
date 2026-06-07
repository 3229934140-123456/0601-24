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

const ADMIN = 'user-1';
const DEV_MEMBER = 'user-1';
const NON_MEMBER = 'user-2';

let testProjectId = null;
let testPipelineId = null;
let testTaskId = null;
let testReleaseId = null;
let secretVarId = null;

function printResult(testName, expected, actual, pass) {
  const status = pass ? '✅ PASS' : '❌ FAIL';
  console.log(`${status} ${testName}`);
  if (!pass) {
    console.log(`   Expected: ${expected}`);
    console.log(`   Actual: ${actual}`);
  }
}

async function runPermissionTests() {
  console.log('========== 权限修复验证测试 ==========\n');

  console.log('--- 准备测试数据 ---');
  
  const newProj = await makeRequest('POST', '/api/projects', { 'x-user-id': ADMIN }, {
    name: 'permission-test-proj',
    description: '权限测试项目'
  });
  testProjectId = newProj.body.data.id;
  console.log(`测试项目 ID: ${testProjectId}`);

  const newPipe = await makeRequest('POST', '/api/pipelines', { 'x-user-id': ADMIN }, {
    projectId: testProjectId,
    name: '测试流水线',
    stages: [
      { name: '构建', steps: [{ name: 'npm install', type: 'script', script: 'npm install' }] }
    ]
  });
  testPipelineId = newPipe.body.data.id;
  console.log(`测试流水线 ID: ${testPipelineId}\n`);

  console.log('==================== 测试 1：流水线权限 ====================');
  console.log('非项目成员操作流水线应该返回 403\n');

  const pipeUpdate = await makeRequest('PUT', `/api/pipelines/${testPipelineId}`, { 'x-user-id': NON_MEMBER }, {
    name: '被篡改的名称'
  });
  printResult(
    '非成员修改流水线名称',
    '403 Forbidden',
    `${pipeUpdate.status} ${pipeUpdate.body.error || ''}`,
    pipeUpdate.status === 403
  );

  const pipeAfter = await makeRequest('GET', `/api/pipelines/${testPipelineId}`, { 'x-user-id': ADMIN });
  printResult(
    '验证流水线名称未被修改',
    '测试流水线',
    pipeAfter.body.data?.name,
    pipeAfter.body.data?.name === '测试流水线'
  );

  const pipeDelete = await makeRequest('DELETE', `/api/pipelines/${testPipelineId}`, { 'x-user-id': NON_MEMBER });
  printResult(
    '非成员删除流水线',
    '403 Forbidden',
    `${pipeDelete.status} ${pipeDelete.body.error || ''}`,
    pipeDelete.status === 403
  );

  const pipeExists = await makeRequest('GET', `/api/pipelines/${testPipelineId}`, { 'x-user-id': ADMIN });
  printResult(
    '验证流水线未被删除',
    '200 exists',
    `${pipeExists.status}`,
    pipeExists.status === 200
  );

  const stageAdd = await makeRequest('POST', `/api/pipelines/${testPipelineId}/stages`, { 'x-user-id': NON_MEMBER }, {
    name: '恶意阶段',
    steps: [{ name: 'test', type: 'script', script: 'echo hack' }]
  });
  printResult(
    '非成员新增阶段',
    '403 Forbidden',
    `${stageAdd.status} ${stageAdd.body.error || ''}`,
    stageAdd.status === 403
  );

  const stagesBefore = pipeAfter.body.data.stages.length;
  const stagesAfterCheck = await makeRequest('GET', `/api/pipelines/${testPipelineId}/stages`, { 'x-user-id': ADMIN });
  printResult(
    '验证阶段未增加',
    `${stagesBefore} stages`,
    `${stagesAfterCheck.body.data?.length} stages`,
    stagesAfterCheck.body.data?.length === stagesBefore
  );

  const firstStageId = pipeAfter.body.data.stages[0]?.id;
  if (firstStageId) {
    const stageUpdate = await makeRequest('PUT', `/api/pipelines/${testPipelineId}/stages/${firstStageId}`, { 'x-user-id': NON_MEMBER }, {
      name: '被篡改的阶段名'
    });
    printResult(
      '非成员修改阶段',
      '403 Forbidden',
      `${stageUpdate.status} ${stageUpdate.body.error || ''}`,
      stageUpdate.status === 403
    );

    const stageDelete = await makeRequest('DELETE', `/api/pipelines/${testPipelineId}/stages/${firstStageId}`, { 'x-user-id': NON_MEMBER });
    printResult(
      '非成员删除阶段',
      '403 Forbidden',
      `${stageDelete.status} ${stageDelete.body.error || ''}`,
      stageDelete.status === 403
    );
  }

  console.log();
  console.log('--- 项目成员应该能正常操作 ---');
  
  const memberPipeUpdate = await makeRequest('PUT', `/api/pipelines/${testPipelineId}`, { 'x-user-id': ADMIN }, {
    name: '修改后的测试流水线'
  });
  printResult(
    '项目管理员修改流水线',
    '200 success',
    `${memberPipeUpdate.status}`,
    memberPipeUpdate.status === 200
  );

  console.log();

  console.log('==================== 测试 2：任务权限 ====================');
  console.log('非项目成员触发/重跑/取消任务应该返回 403\n');

  const triggerNonMember = await makeRequest('POST', '/api/tasks/trigger', { 'x-user-id': NON_MEMBER }, {
    pipelineId: testPipelineId,
    branch: 'main'
  });
  printResult(
    '非成员触发任务',
    '403 Forbidden',
    `${triggerNonMember.status} ${triggerNonMember.body.error || ''}`,
    triggerNonMember.status === 403
  );

  const triggerMember = await makeRequest('POST', '/api/tasks/trigger', { 'x-user-id': ADMIN }, {
    pipelineId: testPipelineId,
    branch: 'main'
  });
  testTaskId = triggerMember.body.data?.id;
  printResult(
    '项目成员触发任务',
    '201 success',
    `${triggerMember.status}`,
    triggerMember.status === 201
  );
  console.log(`   任务 ID: ${testTaskId}`);

  if (testTaskId) {
    const rerunNonMember = await makeRequest('POST', `/api/tasks/${testTaskId}/rerun`, { 'x-user-id': NON_MEMBER });
    printResult(
      '非成员重跑任务',
      '403 Forbidden',
      `${rerunNonMember.status} ${rerunNonMember.body.error || ''}`,
      rerunNonMember.status === 403
    );

    const cancelNonMember = await makeRequest('POST', `/api/tasks/${testTaskId}/cancel`, { 'x-user-id': NON_MEMBER });
    printResult(
      '非成员取消任务',
      '403 Forbidden',
      `${cancelNonMember.status} ${cancelNonMember.body.error || ''}`,
      cancelNonMember.status === 403
    );
  }

  console.log();
  console.log('--- 项目成员应该能正常操作 ---');

  if (testTaskId) {
    const cancelMember = await makeRequest('POST', `/api/tasks/${testTaskId}/cancel`, { 'x-user-id': ADMIN });
    printResult(
      '项目管理员取消任务',
      '200 success',
      `${cancelMember.status}`,
      cancelMember.status === 200
    );

    const rerunMember = await makeRequest('POST', `/api/tasks/${testTaskId}/rerun`, { 'x-user-id': ADMIN });
    printResult(
      '项目管理员重跑任务',
      '201 success',
      `${rerunMember.status}`,
      rerunMember.status === 201
    );
  }

  console.log();

  console.log('==================== 测试 3：制品与发布权限 ====================');
  console.log('非项目成员上传制品/创建发布/发布/回滚应该返回 403\n');

  await new Promise(r => setTimeout(r, 2000));
  const tasks = await makeRequest('GET', `/api/tasks?projectId=${testProjectId}`, { 'x-user-id': ADMIN });
  const successTask = tasks.body.data?.find(t => t.status === 'success' || t.status === 'running');
  const artifactTaskId = successTask?.id || testTaskId;
  console.log(`   使用任务 ID 测试制品: ${artifactTaskId}`);

  const artifactNonMember = await makeRequest('POST', '/api/artifacts/artifacts', { 'x-user-id': NON_MEMBER }, {
    taskId: artifactTaskId,
    name: 'malware.tar.gz',
    type: 'file',
    path: '/tmp/malware.tar.gz'
  });
  printResult(
    '非成员上传制品',
    '403 Forbidden',
    `${artifactNonMember.status} ${artifactNonMember.body.error || ''}`,
    artifactNonMember.status === 403
  );

  const releaseNonMember = await makeRequest('POST', '/api/artifacts/releases', { 'x-user-id': NON_MEMBER }, {
    projectId: testProjectId,
    version: '9.9.9',
    name: '恶意发布'
  });
  printResult(
    '非成员创建发布',
    '403 Forbidden',
    `${releaseNonMember.status} ${releaseNonMember.body.error || ''}`,
    releaseNonMember.status === 403
  );

  const releaseMember = await makeRequest('POST', '/api/artifacts/releases', { 'x-user-id': ADMIN }, {
    projectId: testProjectId,
    version: '1.0.0',
    name: '测试发布'
  });
  testReleaseId = releaseMember.body.data?.id;
  printResult(
    '项目管理员创建发布',
    '201 success',
    `${releaseMember.status}`,
    releaseMember.status === 201
  );
  console.log(`   发布 ID: ${testReleaseId}`);

  if (testReleaseId) {
    const publishNonMember = await makeRequest('POST', `/api/artifacts/releases/${testReleaseId}/publish`, { 'x-user-id': NON_MEMBER });
    printResult(
      '非成员发布版本',
      '403 Forbidden',
      `${publishNonMember.status} ${publishNonMember.body.error || ''}`,
      publishNonMember.status === 403
    );

    const publishMember = await makeRequest('POST', `/api/artifacts/releases/${testReleaseId}/publish`, { 'x-user-id': ADMIN });
    printResult(
      '项目管理员发布版本',
      '200 success',
      `${publishMember.status}`,
      publishMember.status === 200
    );

    const rollbackNonMember = await makeRequest('POST', `/api/artifacts/releases/${testReleaseId}/rollback`, { 'x-user-id': NON_MEMBER });
    printResult(
      '非成员回滚版本',
      '403 Forbidden',
      `${rollbackNonMember.status} ${rollbackNonMember.body.error || ''}`,
      rollbackNonMember.status === 403
    );

    const rollbackMember = await makeRequest('POST', `/api/artifacts/releases/${testReleaseId}/rollback`, { 'x-user-id': ADMIN });
    printResult(
      '项目管理员回滚版本',
      '200 success',
      `${rollbackMember.status}`,
      rollbackMember.status === 200
    );
  }

  console.log();

  console.log('==================== 测试 4：密钥变量打码 ====================');
  console.log('密钥变量在所有接口响应中都应该是打码的\n');

  const createSecretVar = await makeRequest('POST', '/api/variables', { 'x-user-id': ADMIN }, {
    key: 'TEST_SECRET_KEY',
    value: 'my-super-secret-password-123',
    scope: 'project',
    projectId: testProjectId,
    secret: true
  });
  secretVarId = createSecretVar.body.data?.id;
  const createValue = createSecretVar.body.data?.value || '';
  const createIsMasked = createValue.includes('****') && !createValue.includes('super-secret');
  printResult(
    '创建密钥变量 - 响应值打码',
    '包含 **** 且不包含明文',
    createValue,
    createIsMasked
  );

  const createNormalVar = await makeRequest('POST', '/api/variables', { 'x-user-id': ADMIN }, {
    key: 'TEST_NORMAL_KEY',
    value: 'normal-value-456',
    scope: 'project',
    projectId: testProjectId,
    secret: false
  });
  const normalValue = createNormalVar.body.data?.value || '';
  const normalIsPlain = normalValue === 'normal-value-456';
  printResult(
    '创建普通变量 - 响应值明文',
    'normal-value-456',
    normalValue,
    normalIsPlain
  );

  const listVars = await makeRequest('GET', `/api/variables?projectId=${testProjectId}`, { 'x-user-id': ADMIN });
  const secretInList = listVars.body.data?.find(v => v.key === 'TEST_SECRET_KEY');
  const listIsMasked = secretInList?.value?.includes('****') && !secretInList?.value?.includes('super-secret');
  printResult(
    '列表查询 - 密钥变量打码',
    '包含 **** 且不包含明文',
    secretInList?.value,
    listIsMasked
  );

  const detailVar = await makeRequest('GET', `/api/variables/${secretVarId}`, { 'x-user-id': ADMIN });
  const detailValue = detailVar.body.data?.value || '';
  const detailIsMasked = detailValue.includes('****') && !detailValue.includes('super-secret');
  printResult(
    '详情查询 - 密钥变量打码',
    '包含 **** 且不包含明文',
    detailValue,
    detailIsMasked
  );

  const updateVar = await makeRequest('PUT', `/api/variables/${secretVarId}`, { 'x-user-id': ADMIN }, {
    value: 'new-secret-value-789'
  });
  const updateValue = updateVar.body.data?.value || '';
  const updateIsMasked = updateValue.includes('****') && !updateValue.includes('new-secret');
  printResult(
    '更新密钥变量 - 响应值打码',
    '包含 **** 且不包含明文',
    updateValue,
    updateIsMasked
  );

  const verifyUpdate = await makeRequest('GET', `/api/variables/${secretVarId}`, { 'x-user-id': ADMIN });
  printResult(
    '更新后详情查询 - 仍然打码',
    '包含 ****',
    verifyUpdate.body.data?.value,
    verifyUpdate.body.data?.value?.includes('****')
  );

  console.log();

  console.log('==================== 测试 5：审计日志正确性 ====================');
  console.log('有权限的操作后，审计日志应记录正确的操作人\n');

  const auditLogs = await makeRequest('GET', `/api/audit?projectId=${testProjectId}&resourceType=release`, { 'x-user-id': ADMIN });
  const releaseLogs = auditLogs.body.data?.filter(l => l.action === 'artifact.release') || [];
  const hasAdminReleaseLog = releaseLogs.some(l => l.userId === ADMIN);
  printResult(
    '发布操作审计日志记录了管理员操作',
    '存在 admin 用户的发布日志',
    `找到 ${releaseLogs.length} 条发布日志, admin 的: ${hasAdminReleaseLog ? '有' : '无'}`,
    hasAdminReleaseLog
  );

  const taskAuditLogs = await makeRequest('GET', `/api/audit?projectId=${testProjectId}&resourceType=task`, { 'x-user-id': ADMIN });
  const triggerLogs = taskAuditLogs.body.data?.filter(l => l.action === 'task.trigger') || [];
  const hasAdminTriggerLog = triggerLogs.some(l => l.userId === ADMIN);
  printResult(
    '任务触发审计日志记录了管理员操作',
    '存在 admin 用户的触发日志',
    `找到 ${triggerLogs.length} 条触发日志, admin 的: ${hasAdminTriggerLog ? '有' : '无'}`,
    hasAdminTriggerLog
  );

  console.log();
  console.log('========== 所有测试完成 ==========');
}

runPermissionTests().catch(console.error);
