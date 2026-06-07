import { Router, Request, Response } from 'express';
import { store } from '../store';
import { NotificationSubscription, NotificationType } from '../types';
import { successResponse, errorResponse, createAuditLog } from '../utils';
import { authMiddleware } from '../middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', (req: Request, res: Response) => {
  const { projectId, userId } = req.query;
  const subs = store.listSubscriptions(
    projectId as string | undefined,
    (userId as string) || req.userId
  );
  res.json(successResponse(subs));
});

router.get('/:subscriptionId', (req: Request, res: Response) => {
  const sub = store.findSubscriptionById(req.params.subscriptionId);
  if (!sub) {
    return res.status(404).json(errorResponse('Subscription not found'));
  }
  res.json(successResponse(sub));
});

router.post('/', (req: Request, res: Response) => {
  const { projectId, eventTypes, notificationType, target } = req.body;
  
  if (!projectId || !eventTypes || !notificationType || !target) {
    return res.status(400).json(errorResponse('projectId, eventTypes, notificationType, target are required'));
  }
  
  const project = store.findProjectById(projectId);
  if (!project) {
    return res.status(404).json(errorResponse('Project not found'));
  }
  
  const sub: NotificationSubscription = {
    id: store.generateId('sub'),
    projectId,
    userId: req.userId!,
    eventTypes,
    notificationType: notificationType as NotificationType,
    target,
    enabled: true,
    createdAt: new Date().toISOString()
  };
  
  store.addSubscription(sub);
  
  createAuditLog('notification.subscribe', req.userId!, 'subscription', sub.id, {
    projectId,
    details: { eventTypes, notificationType }
  });
  
  res.status(201).json(successResponse(sub, 'Subscription created successfully'));
});

router.put('/:subscriptionId', (req: Request, res: Response) => {
  const subscriptionId = req.params.subscriptionId;
  const { eventTypes, notificationType, target, enabled } = req.body;
  
  const sub = store.findSubscriptionById(subscriptionId);
  if (!sub) {
    return res.status(404).json(errorResponse('Subscription not found'));
  }
  
  if (sub.userId !== req.userId && req.currentUser?.role !== 'admin') {
    return res.status(403).json(errorResponse('Forbidden'));
  }
  
  const updates: Partial<NotificationSubscription> = {};
  if (eventTypes !== undefined) updates.eventTypes = eventTypes;
  if (notificationType !== undefined) updates.notificationType = notificationType;
  if (target !== undefined) updates.target = target;
  if (enabled !== undefined) updates.enabled = enabled;
  
  const updated = store.updateSubscription(subscriptionId, updates);
  
  res.json(successResponse(updated, 'Subscription updated successfully'));
});

router.delete('/:subscriptionId', (req: Request, res: Response) => {
  const subscriptionId = req.params.subscriptionId;
  
  const sub = store.findSubscriptionById(subscriptionId);
  if (!sub) {
    return res.status(404).json(errorResponse('Subscription not found'));
  }
  
  if (sub.userId !== req.userId && req.currentUser?.role !== 'admin') {
    return res.status(403).json(errorResponse('Forbidden'));
  }
  
  store.deleteSubscription(subscriptionId);
  
  createAuditLog('notification.unsubscribe', req.userId!, 'subscription', subscriptionId, {
    projectId: sub.projectId,
    details: {}
  });
  
  res.json(successResponse(null, 'Subscription deleted successfully'));
});

export const notificationRouter = router;
