import { Router, Request, Response } from 'express';
import { store } from '../store';
import { successResponse, errorResponse, createAuditLog, sendNotification } from '../utils';
import { authMiddleware } from '../middleware';
import { resumeTaskAfterApproval, failTaskAfterRejection } from '../services/taskExecutor';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const { taskId, status } = req.query;
  const approvals = store.listApprovals(
    taskId as string | undefined,
    status as string | undefined
  );
  res.json(successResponse(approvals));
});

router.get('/:approvalId', (req: Request, res: Response) => {
  const approval = store.findApprovalById(req.params.approvalId);
  if (!approval) {
    return res.status(404).json(errorResponse('Approval not found'));
  }
  res.json(successResponse(approval));
});

router.post('/:approvalId/approve', (req: Request, res: Response) => {
  const approvalId = req.params.approvalId;
  const { comment } = req.body;
  const userId = req.userId!;
  
  const approval = store.findApprovalById(approvalId);
  if (!approval) {
    return res.status(404).json(errorResponse('Approval not found'));
  }
  
  if (approval.status !== 'pending') {
    return res.status(400).json(errorResponse(`Approval already ${approval.status}`));
  }
  
  if (approval.approvers.length > 0 && !approval.approvers.includes(userId)) {
    return res.status(403).json(errorResponse('You are not an approver'));
  }
  
  if (approval.approvedBy.includes(userId)) {
    return res.status(400).json(errorResponse('You have already approved'));
  }
  
  const now = new Date().toISOString();
  const approvedBy = [...approval.approvedBy, userId];
  const isApproved = approvedBy.length >= approval.minApprovals;
  
  const updated = store.updateApproval(approvalId, {
    approvedBy,
    status: isApproved ? 'approved' : 'pending',
    decidedAt: isApproved ? now : undefined,
    decidedBy: isApproved ? userId : undefined,
    comment: comment || approval.comment
  });
  
  const task = store.findTaskById(approval.taskId);
  if (task) {
    createAuditLog('approval.approve', userId, 'approval', approvalId, {
      projectId: task.projectId,
      details: { taskId: approval.taskId, comment }
    });
  }
  
  if (isApproved && task) {
    sendNotification('approval.approved', task.projectId, {
      approvalId,
      taskId: approval.taskId
    });
    resumeTaskAfterApproval(approval.taskId, approval.stageId);
  }
  
  res.json(successResponse(updated, isApproved ? 'Approval completed' : 'Approval recorded'));
});

router.post('/:approvalId/reject', (req: Request, res: Response) => {
  const approvalId = req.params.approvalId;
  const { comment } = req.body;
  const userId = req.userId!;
  
  const approval = store.findApprovalById(approvalId);
  if (!approval) {
    return res.status(404).json(errorResponse('Approval not found'));
  }
  
  if (approval.status !== 'pending') {
    return res.status(400).json(errorResponse(`Approval already ${approval.status}`));
  }
  
  if (approval.approvers.length > 0 && !approval.approvers.includes(userId)) {
    return res.status(403).json(errorResponse('You are not an approver'));
  }
  
  const now = new Date().toISOString();
  const updated = store.updateApproval(approvalId, {
    status: 'rejected',
    decidedAt: now,
    decidedBy: userId,
    comment: comment || approval.comment
  });
  
  const task = store.findTaskById(approval.taskId);
  if (task) {
    createAuditLog('approval.reject', userId, 'approval', approvalId, {
      projectId: task.projectId,
      details: { taskId: approval.taskId, comment }
    });
    
    sendNotification('approval.rejected', task.projectId, {
      approvalId,
      taskId: approval.taskId,
      reason: comment
    });
    
    failTaskAfterRejection(approval.taskId, approval.stageId);
  }
  
  res.json(successResponse(updated, 'Approval rejected'));
});

router.post('/:approvalId/submit', (req: Request, res: Response) => {
  const approvalId = req.params.approvalId;
  const userId = req.userId!;
  
  const approval = store.findApprovalById(approvalId);
  if (!approval) {
    return res.status(404).json(errorResponse('Approval not found'));
  }
  
  if (approval.status !== 'pending') {
    return res.status(400).json(errorResponse(`Approval already ${approval.status}`));
  }
  
  createAuditLog('approval.submit', userId, 'approval', approvalId, {
    projectId: store.findTaskById(approval.taskId)?.projectId,
    details: { taskId: approval.taskId }
  });
  
  res.json(successResponse(approval, 'Approval submitted'));
});

export const approvalRouter = router;
