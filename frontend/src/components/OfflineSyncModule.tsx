"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Wifi,
  WifiOff,
  RefreshCw,
  UploadCloud,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Shield,
  GitMerge,
  Database,
} from "lucide-react";
import { useI18n } from "@/i18n";
import type { OfflineSyncQueueItem } from "@/lib/offline/db";
import {
  clearCompletedQueueItems,
  discardQueuedOperation,
  enqueueOfflineMutation,
  getAllQueuedItems,
  loadOfflineSnapshot,
  pullFreshOfflineSnapshot,
  pushSyncQueue,
} from "@/lib/offline/sync";
import type { HouseholdRecord } from "./types";

interface OfflineSyncModuleProps {
  isOffline: boolean;
  simulateOffline: boolean;
  onToggleSimulateOffline: () => void;
  households: HouseholdRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

export function OfflineSyncModule({
  isOffline,
  simulateOffline,
  onToggleSimulateOffline,
  households,
  onRefresh,
  onNotify,
}: OfflineSyncModuleProps) {
  const { t } = useI18n();
  const [queue, setQueue] = useState<OfflineSyncQueueItem[]>([]);
  const [cacheInfo, setCacheInfo] = useState<{ syncedAt: string; counts: Record<string, number> } | null>(
    null
  );
  const [syncing, setSyncing] = useState(false);
  const [swStatus, setSwStatus] = useState("Checking...");

  const reloadLocalState = useCallback(async () => {
    const items = await getAllQueuedItems();
    setQueue(items);
    const snap = await loadOfflineSnapshot();
    if (snap) {
      const counts: Record<string, number> = {};
      for (const [k, v] of Object.entries(snap.data)) {
        if (Array.isArray(v)) counts[k] = v.length;
      }
      setCacheInfo({ syncedAt: snap.syncedAt, counts });
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void reloadLocalState();
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistration().then((reg) => {
          if (active) setSwStatus(reg?.active ? "Active (App Shell Cached)" : "Registered");
        });
      } else {
        setSwStatus("Not supported in this browser");
      }
    });
    return () => {
      active = false;
    };
  }, [reloadLocalState]);

  async function handlePullCache() {
    if (isOffline) {
      onNotify("Reconnect online to pull a fresh offline snapshot.", "warning");
      return;
    }
    setSyncing(true);
    const res = await pullFreshOfflineSnapshot();
    setSyncing(false);
    if (res.ok) {
      onNotify("Local IndexedDB offline snapshot updated.", "success");
      await reloadLocalState();
    } else {
      onNotify("Could not refresh offline snapshot.", "error");
    }
  }

  async function handlePushAll() {
    if (isOffline) {
      onNotify("Currently offline. Reconnect first to synchronize queued mutations.", "warning");
      return;
    }
    setSyncing(true);
    const res = await pushSyncQueue();
    setSyncing(false);
    await reloadLocalState();
    await onRefresh();
    if (res.conflictCount > 0) {
      onNotify(
        `Sync finished: ${res.syncedCount} completed, ${res.conflictCount} conflict(s) require manual resolution.`,
        "warning"
      );
    } else if (res.failedCount > 0) {
      onNotify(`Sync finished with ${res.failedCount} failed item(s). Retry available.`, "error");
    } else {
      onNotify(`Synchronized ${res.syncedCount} offline mutation(s) cleanly.`, "success");
    }
  }

  async function resolveConflictKeepServer(opId: string) {
    await discardQueuedOperation(opId);
    await pullFreshOfflineSnapshot();
    await reloadLocalState();
    await onRefresh();
    onNotify("Conflict resolved: server version preserved.", "success");
  }

  async function resolveConflictForceLocal(opId: string) {
    setSyncing(true);
    const res = await pushSyncQueue(opId, true);
    setSyncing(false);
    await reloadLocalState();
    await onRefresh();
    if (res.syncedCount > 0) {
      onNotify("Conflict resolved: local field edits applied to server.", "success");
    }
  }

  async function simulateConflictScenario() {
    const target = households[0];
    if (!target) {
      onNotify("No household record available to test conflict detection.", "warning");
      return;
    }
    // Enqueue a stale-version update intentionally (expectedVersion = 0 vs server version >= 1)
    await enqueueOfflineMutation({
      entityType: "household",
      action: "update",
      entityId: target.id,
      expectedVersion: Math.max(0, target.version - 1) || 999,
      payload: {
        headName: target.headName,
        notes: `${target.notes} [Offline field update @ ${new Date().toLocaleTimeString()}]`,
      },
    });
    await reloadLocalState();
    await onRefresh();
    onNotify(
      "Queued a stale-version offline household edit. Click 'Sync Pending Queue' while online to trigger real conflict detection!",
      "warning"
    );
  }

  const conflicts = queue.filter((q) => q.status === "conflict");

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("offline.title")}</h2>
          <p className="text-sm text-slate-600">{t("offline.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onToggleSimulateOffline}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
              simulateOffline
                ? "bg-amber-600 text-white border-amber-700"
                : "bg-white text-slate-800 border-slate-300 hover:bg-slate-50"
            }`}
          >
            {simulateOffline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
            {simulateOffline ? t("app.goOnline") : t("app.simulateOffline")}
          </button>
          <button
            type="button"
            disabled={syncing || isOffline}
            onClick={handlePushAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <UploadCloud className="h-4 w-4" />
            {syncing ? t("app.syncing") : t("offline.pushQueue")}
          </button>
        </div>
      </div>

      {/* Honest Storage Security Notice */}
      <div className="rounded-xl bg-slate-100 border border-slate-300 px-4 py-3 text-xs text-slate-700 flex items-center gap-2.5">
        <Shield className="h-4 w-4 text-slate-600 shrink-0" />
        <span>{t("offline.securityNotice")}</span>
      </div>

      {/* Status Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-semibold text-slate-500 uppercase">{t("offline.networkStatus")}</div>
          <div className="mt-2 flex items-center gap-2">
            {isOffline ? (
              <>
                <WifiOff className="h-5 w-5 text-amber-600" />
                <span className="text-lg font-bold text-amber-800">{t("app.offlineMode")}</span>
              </>
            ) : (
              <>
                <Wifi className="h-5 w-5 text-emerald-600" />
                <span className="text-lg font-bold text-emerald-800">{t("app.onlineMode")}</span>
              </>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">PWA Service Worker: {swStatus}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-semibold text-slate-500 uppercase">{t("offline.cachedRecords")}</div>
          <div className="mt-2 text-sm text-slate-700">
            {cacheInfo ? (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(cacheInfo.counts).map(([k, v]) => (
                  <span key={k} className="text-[11px] bg-slate-100 px-2 py-0.5 rounded font-medium">
                    {k}: {v}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500">Not pulled yet</span>
            )}
          </div>
          <button
            type="button"
            disabled={syncing || isOffline}
            onClick={handlePullCache}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("offline.refreshCache")}
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Conflict Testing</div>
            <p className="text-xs text-slate-600 mt-1">
              Verify optimistic version locking & manual resolution UI without silent overwrites.
            </p>
          </div>
          <button
            type="button"
            onClick={simulateConflictScenario}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 px-3 py-1.5 text-xs font-semibold self-start cursor-pointer"
          >
            <GitMerge className="h-3.5 w-3.5" />
            {t("offline.testConflict")}
          </button>
        </div>
      </div>

      {/* Conflict Resolution Panel */}
      {conflicts.length > 0 && (
        <div className="rounded-xl bg-red-50 border border-red-300 p-5 space-y-4">
          <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            {t("offline.conflictsTitle")} ({conflicts.length})
          </div>
          {conflicts.map((c) => (
            <div key={c.operationId} className="bg-white rounded-xl border border-red-200 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                {c.entityType.toUpperCase()} #{c.entityId} · Operation: {c.operationId}
              </div>
              <div className="grid md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                  <div className="font-bold text-amber-900 mb-1">Local Queued Payload</div>
                  <pre className="overflow-x-auto text-[11px]">
                    {JSON.stringify(c.payload, null, 2)}
                  </pre>
                </div>
                <div className="rounded-lg bg-sky-50 border border-sky-200 p-3">
                  <div className="font-bold text-sky-900 mb-1">Current Server Record</div>
                  <pre className="overflow-x-auto text-[11px]">
                    {JSON.stringify(c.serverConflictRecord || {}, null, 2)}
                  </pre>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => resolveConflictKeepServer(c.operationId)}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  {t("offline.keepServer")}
                </button>
                <button
                  type="button"
                  disabled={syncing || isOffline}
                  onClick={() => resolveConflictForceLocal(c.operationId)}
                  className="rounded-lg bg-red-700 hover:bg-red-800 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  {t("offline.forceLocal")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Persistent Sync Queue List */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
            <Database className="h-4 w-4 text-emerald-700" />
            IndexedDB Sync Queue ({queue.length})
          </div>
          {queue.some((q) => q.status === "completed") && (
            <button
              type="button"
              onClick={async () => {
                await clearCompletedQueueItems();
                await reloadLocalState();
              }}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {t("offline.clearCompleted")}
            </button>
          )}
        </div>

        {queue.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <CheckCircle2 className="h-7 w-7 text-emerald-500" />
            <span>{t("offline.queueEmpty")}</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {queue.map((item) => (
              <div
                key={item.operationId}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold uppercase text-slate-900">
                      {item.action} {item.entityType}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{item.operationId}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                        item.status === "completed"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.status === "conflict"
                            ? "bg-red-100 text-red-800"
                            : item.status === "failed"
                              ? "bg-orange-100 text-orange-800"
                              : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="text-slate-600 truncate max-w-xl font-mono text-[11px]">
                    {JSON.stringify(item.payload)}
                  </div>
                  {item.errorMessage && (
                    <div className="text-red-700 font-medium">{item.errorMessage}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.status === "failed" && (
                    <button
                      type="button"
                      disabled={isOffline || syncing}
                      onClick={async () => {
                        await pushSyncQueue(item.operationId);
                        await reloadLocalState();
                        await onRefresh();
                      }}
                      className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
                    >
                      {t("offline.retryItem")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await discardQueuedOperation(item.operationId);
                      await reloadLocalState();
                      await onRefresh();
                    }}
                    className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                    title="Remove from local queue"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
