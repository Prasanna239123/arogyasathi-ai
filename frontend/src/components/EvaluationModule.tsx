"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Play, CheckCircle2, XCircle, Lock, Gauge } from "lucide-react";
import { useI18n } from "@/i18n";
import type { AppUser } from "./types";

interface EvaluationModuleProps {
  user: AppUser;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

interface BenchmarkCaseResult {
  id: string;
  label: string;
  passed: boolean;
  abstained: boolean;
  expectedAbstain: boolean;
  citationValidityScore: number;
  citationCount: number;
  topCitation: string;
  latencyMs: number;
  providerUsed: string;
}

interface EvalRunPayload {
  executedAt: string;
  totalCases: number;
  passedCases: number;
  passRate: number;
  citationValidityScore: number;
  avgLatencyMs: number;
  results: BenchmarkCaseResult[];
}

interface QueryLogRow {
  id: number;
  queryText: string;
  queryLanguage: string;
  responseLanguage: string;
  abstained: boolean;
  grounded: boolean;
  citationValidityScore: number;
  latencyMs: number;
  providerUsed: string;
  createdAt: string;
}

export function EvaluationModule({ user, onNotify }: EvaluationModuleProps) {
  const { t } = useI18n();
  const canEvaluate = ["supervisor", "admin", "protocol_reviewer"].includes(user.role);
  const [running, setRunning] = useState(false);
  const [suiteResult, setSuiteResult] = useState<EvalRunPayload | null>(null);
  const [summary, setSummary] = useState<{
    totalQueries: number;
    groundedRate: number;
    abstentionRate: number;
    citationValidityScore: number;
    avgLatencyMs: number;
  } | null>(null);
  const [logs, setLogs] = useState<QueryLogRow[]>([]);

  const loadTelemetry = useCallback(async () => {
    if (!canEvaluate) return;
    const res = await fetch("/api/ai/evaluate");
    if (!res.ok) return;
    const json = (await res.json()) as {
      summary: {
        totalQueries: number;
        groundedRate: number;
        abstentionRate: number;
        citationValidityScore: number;
        avgLatencyMs: number;
      };
      recentLogs: QueryLogRow[];
    };
    setSummary(json.summary);
    setLogs(json.recentLogs || []);
  }, [canEvaluate]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadTelemetry();
    });
    return () => {
      active = false;
    };
  }, [loadTelemetry]);

  async function runSuite() {
    setRunning(true);
    try {
      const res = await fetch("/api/ai/evaluate", { method: "POST" });
      const json = (await res.json()) as EvalRunPayload & { error?: string };
      if (!res.ok) {
        onNotify(json.error || "Evaluation failed.", "error");
        return;
      }
      setSuiteResult(json);
      onNotify(
        `AI Evaluation complete: ${json.passedCases}/${json.totalCases} passed (Citation Validity: ${Math.round(json.citationValidityScore * 100)}%).`,
        "success"
      );
      await loadTelemetry();
    } finally {
      setRunning(false);
    }
  }

  if (!canEvaluate) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
        <Lock className="h-8 w-8 text-amber-600 mx-auto" />
        <h3 className="font-bold text-slate-900">Supervisor, Protocol Reviewer, or Admin Role Required</h3>
        <p className="text-sm text-slate-600">
          Switch to a Supervisor, Reviewer, or Admin demo account to execute the live RAG evaluation benchmark suite.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("evaluation.title")}</h2>
          <p className="text-sm text-slate-600">{t("evaluation.subtitle")}</p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={runSuite}
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
        >
          <Play className="h-4 w-4" />
          {running ? t("evaluation.running") : t("evaluation.runSuite")}
        </button>
      </div>

      {/* Live Summary Metrics */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("evaluation.citationValidity")}</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {Math.round(summary.citationValidityScore * 100)}%
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("evaluation.groundedRate")}</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {Math.round(summary.groundedRate * 100)}%
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("evaluation.avgLatency")}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{summary.avgLatencyMs} ms</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Logged Queries</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{summary.totalQueries}</div>
          </div>
        </div>
      )}

      {/* Executed Benchmark Suite Table */}
      {suiteResult && (
        <div className="bg-white rounded-xl border border-emerald-200 overflow-hidden">
          <div className="bg-emerald-50/70 px-5 py-3.5 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-emerald-950 flex items-center gap-2">
              <Gauge className="h-4 w-4 text-emerald-700" />
              Live Benchmark Results — {suiteResult.passedCases}/{suiteResult.totalCases} Passed (
              {Math.round(suiteResult.passRate * 100)}%)
            </div>
            <div className="text-xs text-emerald-800 font-semibold">
              Citation Validity: {Math.round(suiteResult.citationValidityScore * 100)}% · Avg{" "}
              {suiteResult.avgLatencyMs} ms
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {suiteResult.results.map((r) => (
              <div
                key={r.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  {r.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold text-slate-900">
                      {r.id}: {r.label}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Top Citation: <span className="font-mono text-slate-700">{r.topCitation}</span> ·
                      Abstained: {String(r.abstained)} (expected {String(r.expectedAbstain)})
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-semibold">
                  <span className="text-emerald-700">
                    Validity: {Math.round(r.citationValidityScore * 100)}%
                  </span>
                  <span className="text-slate-500">{r.latencyMs} ms</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Query Logs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
          {t("evaluation.recentLogs")} ({logs.length})
        </div>
        {logs.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">{t("app.emptyState")}</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <th className="py-2.5 px-4">Query</th>
                <th className="py-2.5 px-4">Languages</th>
                <th className="py-2.5 px-4">Validity</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.slice(0, 15).map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 max-w-md truncate font-medium text-slate-900">
                    {log.queryText}
                  </td>
                  <td className="py-2.5 px-4 uppercase font-mono">
                    {log.queryLanguage} → {log.responseLanguage}
                  </td>
                  <td className="py-2.5 px-4 font-bold text-emerald-700">
                    {Math.round(log.citationValidityScore * 100)}%
                  </td>
                  <td className="py-2.5 px-4">
                    {log.abstained ? (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                        Abstained
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                        Grounded
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">{log.latencyMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
