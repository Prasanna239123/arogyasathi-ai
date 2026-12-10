"use client";

import { offlineDb, createOperationId, type OfflineSyncQueueItem } from "./db";

export async function enqueueOfflineMutation(params: {
  entityType: OfflineSyncQueueItem["entityType"];
  action: OfflineSyncQueueItem["action"];
  entityId?: number | null;
  expectedVersion?: number;
  payload: Record<string, unknown>;
}): Promise<OfflineSyncQueueItem> {
  const now = new Date().toISOString();
  const item: OfflineSyncQueueItem = {
    operationId: createOperationId(params.entityType),
    entityType: params.entityType,
    action: params.action,
    entityId: params.entityId ?? null,
    expectedVersion: params.expectedVersion,
    payload: params.payload,
    status: "pending",
    errorMessage: "",
    serverConflictRecord: null,
    retryCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await offlineDb.syncQueue.put(item);
  return item;
}

export async function getAllQueuedItems(): Promise<OfflineSyncQueueItem[]> {
  return offlineDb.syncQueue.orderBy("createdAt").reverse().toArray();
}

export async function getPendingCount(): Promise<number> {
  return offlineDb.syncQueue
    .where("status")
    .anyOf(["pending", "failed", "conflict"])
    .count();
}

export async function saveOfflineSnapshot(data: Record<string, unknown>, syncedAt: string): Promise<void> {
  await offlineDb.cacheSnapshots.put({
    key: "main_snapshot",
    data,
    syncedAt,
  });
}

export async function loadOfflineSnapshot(): Promise<{
  data: Record<string, unknown>;
  syncedAt: string;
} | null> {
  const rec = await offlineDb.cacheSnapshots.get("main_snapshot");
  if (!rec) return null;
  return { data: rec.data, syncedAt: rec.syncedAt };
}

export async function pullFreshOfflineSnapshot(): Promise<{
  ok: boolean;
  data?: Record<string, unknown>;
  syncedAt?: string;
}> {
  try {
    const res = await fetch("/api/sync/pull", { cache: "no-store" });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as { data: Record<string, unknown>; syncedAt: string };
    await saveOfflineSnapshot(json.data, json.syncedAt);
    return { ok: true, data: json.data, syncedAt: json.syncedAt };
  } catch {
    return { ok: false };
  }
}

export async function pushSyncQueue(
  overrideOperationId?: string,
  forceApply = false
): Promise<{
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
}> {
  const items = overrideOperationId
    ? await offlineDb.syncQueue.where("operationId").equals(overrideOperationId).toArray()
    : await offlineDb.syncQueue.where("status").anyOf(["pending", "failed"]).toArray();

  if (items.length === 0) {
    return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
  }

  // Mark syncing
  for (const item of items) {
    await offlineDb.syncQueue.update(item.operationId, {
      status: "syncing",
      updatedAt: new Date().toISOString(),
    });
  }

  try {
    const res = await fetch("/api/sync/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operations: items.map((i) => ({
          operationId: i.operationId,
          entityType: i.entityType,
          action: i.action,
          entityId: i.entityId ?? null,
          expectedVersion: i.expectedVersion,
          forceApply: forceApply && i.operationId === overrideOperationId,
          payload: i.payload,
        })),
      }),
    });

    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status}`);
    }

    const body = (await res.json()) as {
      results: Array<{
        operationId: string;
        status: "completed" | "conflict" | "failed";
        error?: string;
        message?: string;
        serverRecord?: Record<string, unknown>;
      }>;
    };

    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (const r of body.results) {
      const existing = items.find((i) => i.operationId === r.operationId);
      if (r.status === "completed") {
        syncedCount += 1;
        await offlineDb.syncQueue.update(r.operationId, {
          status: "completed",
          errorMessage: "",
          serverConflictRecord: null,
          updatedAt: new Date().toISOString(),
        });
      } else if (r.status === "conflict") {
        conflictCount += 1;
        await offlineDb.syncQueue.update(r.operationId, {
          status: "conflict",
          errorMessage: r.message || "Version conflict detected.",
          serverConflictRecord: r.serverRecord || null,
          updatedAt: new Date().toISOString(),
        });
      } else {
        failedCount += 1;
        await offlineDb.syncQueue.update(r.operationId, {
          status: "failed",
          errorMessage: r.error || "Sync failed",
          retryCount: (existing?.retryCount || 0) + 1,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    if (syncedCount > 0) {
      await pullFreshOfflineSnapshot();
    }

    return { syncedCount, conflictCount, failedCount };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network unavailable";
    for (const item of items) {
      await offlineDb.syncQueue.update(item.operationId, {
        status: "failed",
        errorMessage: msg,
        retryCount: item.retryCount + 1,
        updatedAt: new Date().toISOString(),
      });
    }
    return { syncedCount: 0, conflictCount: 0, failedCount: items.length };
  }
}

export async function discardQueuedOperation(operationId: string): Promise<void> {
  await offlineDb.syncQueue.delete(operationId);
}

export async function clearCompletedQueueItems(): Promise<void> {
  await offlineDb.syncQueue.where("status").equals("completed").delete();
}
