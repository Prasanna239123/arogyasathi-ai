"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { Download, BarChart3, Lock, RefreshCw } from "lucide-react";
import { useI18n } from "@/i18n";
import type { AnalyticsPayload, AppUser } from "./types";

interface SupervisorModuleProps {
  analytics: AnalyticsPayload | null;
  user: AppUser;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

const CHART_COLORS = ["#059669", "#0284C7", "#D97706", "#DC2626", "#6366F1"];

export function SupervisorModule({
  analytics,
  user,
  onRefresh,
  onNotify,
}: SupervisorModuleProps) {
  const { t } = useI18n();
  const canExport = user.role === "supervisor" || user.role === "admin";

  function handleExportClick(e: React.MouseEvent) {
    if (!canExport) {
      e.preventDefault();
      onNotify(t("supervisor.exportRestricted"), "warning");
    }
  }

  if (!analytics) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
        Loading live database analytics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("supervisor.title")}</h2>
          <p className="text-sm text-slate-600">{t("supervisor.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("app.refresh")}
        </button>
      </div>

      {/* Top Real-Time Totals */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Patients", val: analytics.totals.patients },
          { label: "High-Risk Patients", val: analytics.totals.highRiskPatients },
          { label: "Completed Visits", val: `${analytics.totals.completedVisits}/${analytics.totals.visits}` },
          { label: "Open Safety Alerts", val: analytics.totals.openSafetyAlerts },
          { label: "Indexed RAG Chunks", val: analytics.totals.indexedChunksTotal },
        ].map((item) => (
          <div key={item.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-medium">{item.label}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{item.val}</div>
          </div>
        ))}
      </div>

      {/* Role-Protected CSV Exports */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-700" />
            {t("supervisor.exportCsv")}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {canExport
              ? "Privacy-aware exports computed live from PostgreSQL (sensitive credentials & patient phone fields omitted)."
              : t("supervisor.exportRestricted")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!canExport ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              <Lock className="h-3.5 w-3.5" />
              Supervisor / Admin Only
            </span>
          ) : (
            [
              { type: "patients", label: t("supervisor.exportPatients") },
              { type: "visits", label: t("supervisor.exportVisits") },
              { type: "referrals", label: t("supervisor.exportReferrals") },
              { type: "alerts", label: t("supervisor.exportAlerts") },
            ].map((btn) => (
              <a
                key={btn.type}
                href={`/api/supervisor/export?type=${encodeURIComponent(btn.type)}`}
                download
                onClick={handleExportClick}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-1.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                {btn.label}
              </a>
            ))
          )}
        </div>
      </div>

      {/* Charts Row 1: Worker Activity & Village Coverage */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">{t("supervisor.workerActivity")}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.workerActivity}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="visitsCompleted" name="Completed Visits" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="householdsAssigned" name="Households" fill="#0284C7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="referralsInitiated" name="Referrals" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">{t("supervisor.villageCoverage")}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.villageCoverage}>
                <XAxis dataKey="village" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="households" name="Total Households" fill="#064E3B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="highRisk" name="High-Risk Households" fill="#EA580C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Visits & Safety Alerts Pie Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">{t("supervisor.visitBreakdown")}</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.visitStatusCounts.filter((x) => x.count > 0)}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {analytics.visitStatusCounts.map((entry, index) => (
                    <Cell key={entry.status} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">{t("supervisor.alertBreakdown")}</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.alertSeverityCounts} layout="vertical">
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis dataKey="severity" type="category" width={130} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Alerts" fill="#DC2626" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Knowledge Base & Sync Monitoring Summary */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">{t("supervisor.kbHealth")}</h4>
          <div className="space-y-1.5 text-xs">
            {analytics.kbStatusCounts.map((k) => (
              <div key={k.status} className="flex justify-between">
                <span className="capitalize text-slate-700">{k.status.replace("_", " ")}</span>
                <span className="font-bold text-slate-900">{k.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">AI Retrieval Telemetry</h4>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-700">Total Logged Queries</span>
              <span className="font-bold">{analytics.aiMetrics.totalQueries}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700">Grounded Rate</span>
              <span className="font-bold text-emerald-700">
                {Math.round(analytics.aiMetrics.groundedRate * 100)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700">Citation Validity</span>
              <span className="font-bold text-emerald-700">
                {Math.round(analytics.aiMetrics.citationValidity * 100)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700">Avg Latency</span>
              <span className="font-bold">{analytics.aiMetrics.avgLatencyMs} ms</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">Offline Sync Monitoring</h4>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-700">Processed Sync Ops</span>
              <span className="font-bold">{analytics.syncMetrics.total}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700">Completed</span>
              <span className="font-bold text-emerald-700">{analytics.syncMetrics.completed}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700">Conflicts Detected</span>
              <span className="font-bold text-amber-700">{analytics.syncMetrics.conflicts}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-700">Failed</span>
              <span className="font-bold text-red-700">{analytics.syncMetrics.failed}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
