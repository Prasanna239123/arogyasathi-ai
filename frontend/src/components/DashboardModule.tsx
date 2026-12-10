"use client";

import React from "react";
import {
  Users,
  Home,
  CalendarCheck,
  Clock,
  Send,
  ShieldAlert,
  BookOpen,
  CloudOff,
  Bot,
  Stethoscope,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { useI18n } from "@/i18n";
import type {
  ActiveTab,
  AnalyticsPayload,
  SafetyAlertRecord,
  VisitRecord,
} from "./types";

interface DashboardModuleProps {
  analytics: AnalyticsPayload | null;
  alerts: SafetyAlertRecord[];
  visits: VisitRecord[];
  pendingSyncCount: number;
  lastCacheSync: string | null;
  isOffline: boolean;
  onNavigate: (tab: ActiveTab) => void;
}

export function DashboardModule({
  analytics,
  alerts,
  visits,
  pendingSyncCount,
  lastCacheSync,
  isOffline,
  onNavigate,
}: DashboardModuleProps) {
  const { t } = useI18n();
  const totals = analytics?.totals;

  const statCards = [
    {
      label: t("dashboard.totalPatients"),
      value: totals?.patients ?? 0,
      icon: Users,
      tone: "text-emerald-700 bg-emerald-50 border-emerald-200",
      tab: "patients" as ActiveTab,
    },
    {
      label: t("dashboard.totalHouseholds"),
      value: totals?.households ?? 0,
      icon: Home,
      tone: "text-teal-700 bg-teal-50 border-teal-200",
      tab: "households" as ActiveTab,
    },
    {
      label: t("dashboard.completedVisits"),
      value: totals?.completedVisits ?? 0,
      icon: CalendarCheck,
      tone: "text-sky-700 bg-sky-50 border-sky-200",
      tab: "visits" as ActiveTab,
    },
    {
      label: t("dashboard.pendingFollowUps"),
      value: totals?.followUpsPending ?? 0,
      icon: Clock,
      tone: "text-amber-700 bg-amber-50 border-amber-200",
      tab: "visits" as ActiveTab,
    },
    {
      label: t("dashboard.openReferrals"),
      value: totals?.referralsOpen ?? 0,
      icon: Send,
      tone: "text-indigo-700 bg-indigo-50 border-indigo-200",
      tab: "referrals" as ActiveTab,
    },
    {
      label: t("dashboard.openSafetyAlerts"),
      value: totals?.openSafetyAlerts ?? 0,
      icon: ShieldAlert,
      tone: "text-red-700 bg-red-50 border-red-200",
      tab: "safety" as ActiveTab,
    },
    {
      label: t("dashboard.approvedProtocols"),
      value: totals?.approvedProtocols ?? 0,
      icon: BookOpen,
      tone: "text-emerald-800 bg-emerald-50 border-emerald-200",
      tab: "knowledge" as ActiveTab,
    },
    {
      label: t("dashboard.queuedOfflineOps"),
      value: pendingSyncCount,
      icon: CloudOff,
      tone:
        pendingSyncCount > 0
          ? "text-orange-700 bg-orange-50 border-orange-200"
          : "text-slate-700 bg-slate-50 border-slate-200",
      tab: "offline" as ActiveTab,
    },
  ];

  const severityBadge = (sev: string) => {
    switch (sev) {
      case "emergency_concern":
        return "bg-red-100 text-red-800 border-red-200";
      case "urgent_attention":
        return "bg-orange-100 text-orange-800 border-orange-200";
      case "review_required":
        return "bg-amber-100 text-amber-800 border-amber-200";
      default:
        return "bg-sky-100 text-sky-800 border-sky-200";
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Offline Cache Indicator */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("dashboard.welcome")}</h2>
          <p className="text-sm text-slate-600 mt-0.5">{t("dashboard.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <div>
            <div className="font-semibold">{t("dashboard.cacheStatus")}</div>
            <div className="text-[11px] text-emerald-700">
              {isOffline
                ? t("app.offlineMode")
                : lastCacheSync
                  ? `Synced: ${new Date(lastCacheSync).toLocaleTimeString()}`
                  : "Connected to PostgreSQL"}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.tab)}
              className="group text-left rounded-xl bg-white border border-slate-200 p-4 shadow-xs hover:border-emerald-400 hover:shadow-sm transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className={`p-2 rounded-lg border ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-emerald-600 transition" />
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">{card.value}</div>
              <div className="text-xs font-medium text-slate-600 mt-0.5">{card.label}</div>
            </button>
          );
        })}
      </div>

      {/* Quick Field Actions */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">{t("dashboard.quickActions")}</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onNavigate("visits")}
            className="flex items-center gap-3 rounded-xl bg-[#064E3B] hover:bg-emerald-800 text-white p-4 text-left transition cursor-pointer"
          >
            <Stethoscope className="h-5 w-5 text-emerald-300 shrink-0" />
            <div>
              <div className="text-sm font-semibold">{t("dashboard.newVisit")}</div>
              <div className="text-xs text-emerald-100/80">Vitals + Auto Safety Rules</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("assistant")}
            className="flex items-center gap-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-950 p-4 text-left transition cursor-pointer"
          >
            <Bot className="h-5 w-5 text-emerald-700 shrink-0" />
            <div>
              <div className="text-sm font-semibold">{t("dashboard.askAssistant")}</div>
              <div className="text-xs text-emerald-700">EN · తెలుగు · हिन्दी + Voice</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("safety")}
            className="flex items-center gap-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-950 p-4 text-left transition cursor-pointer"
          >
            <ShieldAlert className="h-5 w-5 text-red-700 shrink-0" />
            <div>
              <div className="text-sm font-semibold">{t("dashboard.runSafetyCheck")}</div>
              <div className="text-xs text-red-700">Zero-LLM Emergency Screening</div>
            </div>
          </button>
        </div>
      </div>

      {/* Bottom Dual Feed: Recent Safety Alerts + Upcoming Visits */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">{t("dashboard.recentAlerts")}</h3>
            <button
              type="button"
              onClick={() => onNavigate("safety")}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              {t("nav.safety")} →
            </button>
          </div>
          {alerts.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">{t("app.emptyState")}</p>
          ) : (
            <div className="space-y-3">
              {alerts.slice(0, 4).map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900">{alert.title}</div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${severityBadge(alert.severity)}`}
                    >
                      {alert.severity.replace("_", " ")}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1 line-clamp-2">{alert.details}</div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{alert.patientName}</span>
                    <span className="uppercase font-semibold">{alert.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">{t("dashboard.upcomingVisits")}</h3>
            <button
              type="button"
              onClick={() => onNavigate("visits")}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              {t("nav.visits")} →
            </button>
          </div>
          {visits.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">{t("app.emptyState")}</p>
          ) : (
            <div className="space-y-3">
              {visits.slice(0, 4).map((visit) => (
                <div
                  key={visit.id}
                  className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 truncate">
                      {visit.patientName || `Patient #${visit.patientId}`}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {visit.visitType.replace("_", " ")} ·{" "}
                      {new Date(visit.scheduledAt).toLocaleDateString()}
                    </div>
                    {visit.symptomsText && (
                      <div className="text-xs text-slate-600 mt-1 truncate">{visit.symptomsText}</div>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                      visit.status === "completed"
                        ? "bg-emerald-100 text-emerald-800"
                        : visit.status === "missed"
                          ? "bg-red-100 text-red-800"
                          : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {visit.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
