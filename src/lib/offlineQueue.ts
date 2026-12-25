import { PendingSyncOperation, StaffRole } from '../types/clinic';

const QUEUE_STORAGE_KEY = 'macare_phase2_sync_queue_v1';

export function createOperationId(prefix = 'op'): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}_${Date.now()}_${hex}`;
}

export function loadOfflineQueue(): PendingSyncOperation[] {
  try {
    const raw = window.localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncOperation[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(ops: PendingSyncOperation[]): void {
  try {
    window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(ops));
  } catch {
    // Storage quota exceeded — leave in memory only
  }
}

export function enqueueOfflineOperation(params: {
  entityType: PendingSyncOperation['entityType'];
  entityId: string;
  action: string;
  payload: Record<string, unknown>;
  previousSnapshot?: Record<string, unknown>;
  baseVersion: number;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
  error?: string;
}): PendingSyncOperation {
  const op: PendingSyncOperation = {
    operationId: createOperationId(params.entityType),
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    payload: params.payload,
    previousSnapshot: params.previousSnapshot,
    baseVersion: params.baseVersion,
    actorEmail: params.actorEmail,
    actorName: params.actorName,
    actorRole: params.actorRole,
    createdAtIso: new Date().toISOString(),
    status: 'Pending Sync',
    attempts: 0,
    lastError: params.error,
  };
  const current = loadOfflineQueue();
  saveOfflineQueue([...current, op]);
  return op;
}

export function updateOfflineOperation(
  operationId: string,
  patch: Partial<PendingSyncOperation>,
): PendingSyncOperation[] {
  const updated = loadOfflineQueue().map((op) =>
    op.operationId === operationId ? { ...op, ...patch } : op,
  );
  saveOfflineQueue(updated);
  return updated;
}

export function removeOfflineOperation(
  operationId: string,
): PendingSyncOperation[] {
  const updated = loadOfflineQueue().filter((op) => op.operationId !== operationId);
  saveOfflineQueue(updated);
  return updated;
}
