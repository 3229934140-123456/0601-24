import { AuditAction, AuditLog } from '../types';
import { store } from '../store';

export function createAuditLog(
  action: AuditAction,
  userId: string,
  resourceType: string,
  resourceId: string,
  options?: { projectId?: string; details?: Record<string, any>; ipAddress?: string }
): AuditLog {
  const log: AuditLog = {
    id: store.generateId('audit'),
    action,
    userId,
    projectId: options?.projectId,
    resourceType,
    resourceId,
    timestamp: new Date().toISOString(),
    details: options?.details,
    ipAddress: options?.ipAddress
  };
  return store.addAuditLog(log);
}

export function successResponse(data?: any, message?: string) {
  return {
    success: true,
    data,
    message
  };
}

export function errorResponse(error: string) {
  return {
    success: false,
    error
  };
}

export function paginatedResponse(data: any[], total: number, page: number, pageSize: number) {
  return {
    success: true,
    data,
    total,
    page,
    pageSize
  };
}

export function calculateDurationMs(start?: string, end?: string): number | undefined {
  if (!start || !end) return undefined;
  return new Date(end).getTime() - new Date(start).getTime();
}

export function maskSecretValue(value: string): string {
  if (value.length <= 4) return '****';
  return `${value.slice(0, 2)}****${value.slice(-2)}`;
}

export function sendNotification(eventType: string, projectId: string, payload: any) {
  const subs = store.listSubscriptions(projectId).filter(
    s => s.enabled && s.eventTypes.includes(eventType)
  );
  subs.forEach(sub => {
    console.log(`[Notification] Sending ${eventType} to ${sub.notificationType}: ${sub.target}`);
  });
  return subs.length;
}
