import Dexie, { type Table } from "dexie";

export interface OfflineSyncQueueItem {
  operationId: string;
  entityType: "household" | "patient" | "visit" | "followup" | "referral" | "safety_alert";
  action: "create" | "update";
  entityId?: number | null;
  expectedVersion?: number;
  payload: Record<string, unknown>;
  status: "pending" | "syncing" | "completed" | "conflict" | "failed";
  errorMessage?: string;
  serverConflictRecord?: Record<string, unknown> | null;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OfflineCacheSnapshot {
  key: string;
  data: Record<string, unknown>;
  syncedAt: string;
}

class ArogyaSathiOfflineDB extends Dexie {
  syncQueue!: Table<OfflineSyncQueueItem, string>;
  cacheSnapshots!: Table<OfflineCacheSnapshot, string>;

  constructor() {
    super("arogyasathi_offline_v1");
    this.version(1).stores({
      syncQueue: "operationId, entityType, status, createdAt",
      cacheSnapshots: "key, syncedAt",
    });
  }
}

export const offlineDb = new ArogyaSathiOfflineDB();

export function createOperationId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
