import { store } from '../store';
import { Task, TaskStatus, StageStatus, StepStatus, Approval } from '../types';
import { sendNotification, createAuditLog } from '../utils';

export async function executeTask(taskId: string) {
  const task = store.findTaskById(taskId);
  if (!task || task.status !== 'pending') return;

  const pipeline = store.findPipelineById(task.pipelineId);
  if (!pipeline) return;

  const now = new Date().toISOString();
  store.updateTask(taskId, {
    status: 'running',
    startTime: now
  });

  executeNextStage(taskId, 0);
}

function executeNextStage(taskId: string, stageIndex: number) {
  const task = store.findTaskById(taskId);
  if (!task || task.status === 'cancelled') return;

  const pipeline = store.findPipelineById(task.pipelineId);
  if (!pipeline) return;

  if (stageIndex >= pipeline.stages.length) {
    completeTask(taskId, 'success');
    return;
  }

  const stage = pipeline.stages[stageIndex];
  const now = new Date().toISOString();

  const stageStatus: StageStatus = {
    stageId: stage.id,
    stageName: stage.name,
    status: 'running',
    steps: stage.steps.map(s => ({
      stepId: s.id,
      stepName: s.name,
      status: 'pending' as TaskStatus
    })),
    startTime: now
  };

  const stageStatuses = [...task.stageStatuses];
  const existingIdx = stageStatuses.findIndex(s => s.stageId === stage.id);
  if (existingIdx !== -1) {
    stageStatuses[existingIdx] = stageStatus;
  } else {
    stageStatuses.push(stageStatus);
  }
  
  store.updateTask(taskId, { stageStatuses });

  const hasApprovalStep = stage.steps.some(s => s.type === 'approval');
  if (hasApprovalStep) {
    const approvalStep = stage.steps.find(s => s.type === 'approval')!;
    const approval: Approval = {
      id: store.generateId('appr'),
      taskId: task.id,
      stageId: stage.id,
      stepId: approvalStep.id,
      title: `${task.pipelineName} - ${stage.name} 审批`,
      description: approvalStep.approvalConfig ? `需要 ${approvalStep.approvalConfig.minApprovals} 人审批` : undefined,
      status: 'pending',
      approvers: approvalStep.approvalConfig?.approvers || [],
      approvedBy: [],
      minApprovals: approvalStep.approvalConfig?.minApprovals || 1,
      createdAt: now
    };
    store.addApproval(approval);
    
    store.updateTask(taskId, { status: 'waiting_approval' });
    
    const stepStatuses = [...stageStatus.steps];
    const approvalStepIdx = stepStatuses.findIndex(s => s.stepId === approvalStep.id);
    if (approvalStepIdx !== -1) {
      stepStatuses[approvalStepIdx] = {
        ...stepStatuses[approvalStepIdx],
        status: 'waiting_approval'
      };
    }
    
    const updatedStageStatuses = store.findTaskById(taskId)!.stageStatuses;
    const stageIdx = updatedStageStatuses.findIndex(s => s.stageId === stage.id);
    if (stageIdx !== -1) {
      updatedStageStatuses[stageIdx].steps = stepStatuses;
      updatedStageStatuses[stageIdx].status = 'waiting_approval';
      store.updateTask(taskId, { stageStatuses: updatedStageStatuses });
    }

    sendNotification('approval.pending', task.projectId, {
      taskId,
      approvalId: approval.id,
      stageName: stage.name
    });
    
    return;
  }

  executeSteps(taskId, stageIndex, 0);
}

function executeSteps(taskId: string, stageIndex: number, stepIndex: number) {
  const task = store.findTaskById(taskId);
  if (!task || task.status === 'cancelled') return;

  const pipeline = store.findPipelineById(task.pipelineId);
  if (!pipeline) return;

  const stage = pipeline.stages[stageIndex];
  if (!stage || stepIndex >= stage.steps.length) {
    completeStage(taskId, stageIndex, 'success');
    return;
  }

  const step = stage.steps[stepIndex];
  const now = new Date().toISOString();

  const taskData = store.findTaskById(taskId)!;
  const stageStatuses = taskData.stageStatuses;
  const stageStatus = stageStatuses.find(s => s.stageId === stage.id);
  if (stageStatus) {
    const stepStatusIdx = stageStatus.steps.findIndex(s => s.stepId === step.id);
    if (stepStatusIdx !== -1) {
      stageStatus.steps[stepStatusIdx] = {
        ...stageStatus.steps[stepStatusIdx],
        status: 'running',
        startTime: now
      };
    }
    store.updateTask(taskId, { stageStatuses });
  }

  const delay = 800 + Math.random() * 1500;
  const timeout = setTimeout(() => {
    const currentTask = store.findTaskById(taskId);
    if (!currentTask) return;

    const success = Math.random() > 0.15;
    const stepEndTime = new Date().toISOString();
    const duration = new Date(stepEndTime).getTime() - new Date(now).getTime();
    const log = success 
      ? `[${step.name}] 执行成功\n耗时: ${duration}ms`
      : `[${step.name}] 执行失败\n错误: 命令执行返回非零退出码`;

    const updatedTask = store.findTaskById(taskId);
    if (!updatedTask || updatedTask.status === 'cancelled') return;

    const updatedStageStatuses = updatedTask.stageStatuses;
    const updatedStageStatus = updatedStageStatuses.find(s => s.stageId === stage.id);
    if (updatedStageStatus) {
      const stepStatusIdx = updatedStageStatus.steps.findIndex(s => s.stepId === step.id);
      if (stepStatusIdx !== -1) {
        updatedStageStatus.steps[stepStatusIdx] = {
          ...updatedStageStatus.steps[stepStatusIdx],
          status: success ? 'success' : 'failed',
          endTime: stepEndTime,
          duration,
          log
        };
      }
      store.updateTask(taskId, { stageStatuses: updatedStageStatuses });
    }

    if (!success) {
      completeStage(taskId, stageIndex, 'failed');
      completeTask(taskId, 'failed');
      return;
    }

    executeSteps(taskId, stageIndex, stepIndex + 1);
  }, delay);

  store.setTaskTimeout(taskId, timeout);
}

function completeStage(taskId: string, stageIndex: number, status: TaskStatus) {
  const task = store.findTaskById(taskId);
  if (!task) return;

  const pipeline = store.findPipelineById(task.pipelineId);
  if (!pipeline) return;

  const stage = pipeline.stages[stageIndex];
  const now = new Date().toISOString();

  const stageStatuses = task.stageStatuses;
  const stageStatus = stageStatuses.find(s => s.stageId === stage.id);
  if (stageStatus) {
    stageStatus.status = status;
    stageStatus.endTime = now;
    if (stageStatus.startTime) {
      stageStatus.duration = new Date(now).getTime() - new Date(stageStatus.startTime).getTime();
    }
  }
  store.updateTask(taskId, { stageStatuses });
}

function completeTask(taskId: string, status: TaskStatus) {
  const task = store.findTaskById(taskId);
  if (!task) return;

  const now = new Date().toISOString();
  const duration = task.startTime 
    ? new Date(now).getTime() - new Date(task.startTime).getTime()
    : undefined;

  store.updateTask(taskId, {
    status,
    endTime: now,
    duration
  });

  if (status === 'success') {
    generateMockArtifacts(taskId);
  }

  const eventType = status === 'success' ? 'task.success' : 'task.failed';
  sendNotification(eventType, task.projectId, {
    taskId,
    status,
    pipelineName: task.pipelineName
  });

  createAuditLog(
    status === 'success' ? 'task.trigger' : 'task.trigger',
    task.triggeredBy,
    'task',
    taskId,
    { projectId: task.projectId, details: { status } }
  );
}

function generateMockArtifacts(taskId: string) {
  const task = store.findTaskById(taskId);
  if (!task) return;

  const artifacts = [
    {
      id: store.generateId('art'),
      taskId: task.id,
      projectId: task.projectId,
      name: 'app-bundle.tar.gz',
      type: 'file' as const,
      size: Math.floor(Math.random() * 10000000) + 1000000,
      path: `/artifacts/${task.id}/app-bundle.tar.gz`,
      version: `1.0.${Math.floor(Math.random() * 100)}`,
      uploadTime: new Date().toISOString()
    },
    {
      id: store.generateId('art'),
      taskId: task.id,
      projectId: task.projectId,
      name: 'app:latest',
      type: 'docker_image' as const,
      size: Math.floor(Math.random() * 500000000) + 100000000,
      path: `registry.example.com/app:${task.id.slice(0, 8)}`,
      version: task.id.slice(0, 8),
      metadata: { image_tag: 'latest' },
      uploadTime: new Date().toISOString()
    }
  ];

  artifacts.forEach(a => store.addArtifact(a));
  store.updateTask(taskId, { artifacts: artifacts.map(a => a.id) });
}

export function resumeTaskAfterApproval(taskId: string, stageId: string) {
  const task = store.findTaskById(taskId);
  if (!task) return;

  const pipeline = store.findPipelineById(task.pipelineId);
  if (!pipeline) return;

  const stageIndex = pipeline.stages.findIndex(s => s.id === stageId);
  if (stageIndex === -1) return;

  const now = new Date().toISOString();
  
  const stageStatuses = task.stageStatuses;
  const stageStatus = stageStatuses.find(s => s.stageId === stageId);
  if (stageStatus) {
    stageStatus.status = 'success';
    stageStatus.endTime = now;
    if (stageStatus.startTime) {
      stageStatus.duration = new Date(now).getTime() - new Date(stageStatus.startTime).getTime();
    }
    stageStatus.steps.forEach(step => {
      if (step.status === 'waiting_approval') {
        step.status = 'success';
        step.endTime = now;
      }
    });
  }
  
  store.updateTask(taskId, { 
    status: 'running',
    stageStatuses 
  });

  executeNextStage(taskId, stageIndex + 1);
}

export function failTaskAfterRejection(taskId: string, stageId: string) {
  const task = store.findTaskById(taskId);
  if (!task) return;

  const pipeline = store.findPipelineById(task.pipelineId);
  if (!pipeline) return;

  const now = new Date().toISOString();
  const stageStatuses = task.stageStatuses;
  const stageStatus = stageStatuses.find(s => s.stageId === stageId);
  if (stageStatus) {
    stageStatus.status = 'failed';
    stageStatus.endTime = now;
    if (stageStatus.startTime) {
      stageStatus.duration = new Date(now).getTime() - new Date(stageStatus.startTime).getTime();
    }
    stageStatus.steps.forEach(step => {
      if (step.status === 'waiting_approval') {
        step.status = 'failed';
        step.endTime = now;
      }
    });
  }

  const endTime = now;
  const duration = task.startTime 
    ? new Date(endTime).getTime() - new Date(task.startTime).getTime()
    : undefined;

  store.updateTask(taskId, {
    status: 'failed',
    endTime,
    duration,
    stageStatuses
  });

  sendNotification('task.failed', task.projectId, {
    taskId,
    status: 'failed',
    reason: 'Approval rejected'
  });
}
