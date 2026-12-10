"use client";

import React, { useState } from "react";
import {
  ShieldAlert,
  AlertOctagon,
  CheckCircle2,
  ArrowUpRight,
  History,
  PlayCircle,
  BookMarked,
} from "lucide-react";
import { useI18n } from "@/i18n";
import { enqueueOfflineMutation } from "@/lib/offline/sync";
import type {
  AppUser,
  PatientRecord,
  SafetyAlertRecord,
  SafetyRuleRecord,
} from "./types";

interface SafetyModuleProps {
  alerts: SafetyAlertRecord[];
  rules: SafetyRuleRecord[];
  patients: PatientRecord[];
  user: AppUser;
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

interface EvalResultItem {
  ruleCode: string;
  name: string;
  severity: string;
  matchedReason: string;
  recommendedAction: string;
  disclaimer: string;
}

export function SafetyModule({
  alerts,
  rules,
  patients,
  user,
  isOffline,
  onRefresh,
  onNotify,
}: SafetyModuleProps) {
  const { language, t } = useI18n();
  const [subTab, setSubTab] = useState<"alerts" | "simulator" | "rules">("alerts");
  const [expandedAudit, setExpandedAudit] = useState<number | null>(null);
  const canResolve = user.role === "supervisor" || user.role === "admin";

  // Deterministic check form
  const [simForm, setSimForm] = useState({
    patientId: patients[0] ? String(patients[0].id) : "",
    temperatureC: "38.9",
    systolicBp: "152",
    spo2: "96",
    symptomsText: "severe headache, blurred vision",
    persist: true,
  });
  const [simResults, setSimResults] = useState<EvalResultItem[] | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  async function runDeterministicCheck(e: React.FormEvent) {
    e.preventDefault();
    setEvaluating(true);
    try {
      if (isOffline) {
        await enqueueOfflineMutation({
          entityType: "safety_alert",
          action: "create",
          payload: {
            patientId: simForm.patientId ? Number(simForm.patientId) : null,
            ruleCode: "DEMO-OFFLINE-CHECK",
            severity: "urgent_attention",
            title: "[SYNTHETIC DEMO] Offline Field Safety Flag",
            details: `Offline safety record: BP=${simForm.systolicBp}, Temp=${simForm.temperatureC}, SpO2=${simForm.spo2}, Symptoms=${simForm.symptomsText} (NOT FOR CLINICAL USE)`,
          },
        });
        onNotify(t("app.savedOffline"), "warning");
        await onRefresh();
        return;
      }

      const res = await fetch("/api/safety/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: simForm.patientId ? Number(simForm.patientId) : null,
          vitals: {
            temperatureC: simForm.temperatureC ? Number(simForm.temperatureC) : null,
            systolicBp: simForm.systolicBp ? Number(simForm.systolicBp) : null,
            spo2: simForm.spo2 ? Number(simForm.spo2) : null,
          },
          symptomsText: simForm.symptomsText,
          language,
          persist: simForm.persist,
        }),
      });
      const json = (await res.json()) as {
        triggeredRules?: EvalResultItem[];
        persistedAlerts?: unknown[];
        error?: string;
      };
      if (!res.ok) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }
      setSimResults(json.triggeredRules || []);
      if (simForm.persist && (json.persistedAlerts?.length || 0) > 0) {
        onNotify(
          `${json.persistedAlerts?.length} deterministic alert(s) persisted with audit history.`,
          "warning"
        );
        await onRefresh();
      }
    } finally {
      setEvaluating(false);
    }
  }

  async function updateAlert(alertId: number, status: string, escalatedTo?: string) {
    if (isOffline) {
      onNotify("Alert review actions require online connectivity.", "warning");
      return;
    }
    const res = await fetch(`/api/safety/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        escalatedTo,
        reviewNotes: `${status} by ${user.name} (${user.role})`,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      onNotify(json.error || t("app.errorGeneric"), "error");
      return;
    }
    onNotify(`Alert marked as ${status}. Audit log recorded.`, "success");
    await onRefresh();
  }

  const severityStyles = (sev: string) => {
    switch (sev) {
      case "emergency_concern":
        return "bg-red-100 text-red-900 border-red-300";
      case "urgent_attention":
        return "bg-orange-100 text-orange-900 border-orange-300";
      case "review_required":
        return "bg-amber-100 text-amber-900 border-amber-300";
      default:
        return "bg-sky-100 text-sky-900 border-sky-300";
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">{t("safety.title")}</h2>
        <p className="text-sm text-slate-600">{t("safety.subtitle")}</p>
      </div>

      {/* Emergency Priority Banner */}
      <div className="rounded-xl bg-red-50 border border-red-300 px-4 py-3 flex items-center gap-3 text-sm font-semibold text-red-900">
        <AlertOctagon className="h-5 w-5 text-red-600 shrink-0" />
        <span>{t("safety.emergencyBanner")}</span>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl bg-slate-200/70 p-1 flex-wrap">
        <button
          type="button"
          onClick={() => setSubTab("alerts")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
            subTab === "alerts" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("safety.tabAlerts")} ({alerts.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("simulator")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
            subTab === "simulator" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("safety.tabSimulator")}
        </button>
        <button
          type="button"
          onClick={() => setSubTab("rules")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
            subTab === "rules" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("safety.tabRules")} ({rules.length})
        </button>
      </div>

      {subTab === "alerts" && (
        <div className="space-y-3">
          {alerts.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
              {t("app.emptyState")}
            </div>
          ) : (
            alerts.map((a) => (
              <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />
                      <span className="font-bold text-slate-900 text-sm">{a.title}</span>
                      <span
                        className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${severityStyles(a.severity)}`}
                      >
                        {a.severity.replace("_", " ")}
                      </span>
                      <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {a.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{a.details}</p>
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                      <span>Patient: {a.patientName}</span>
                      <span>Rule: {a.ruleCode}</span>
                      <span>{new Date(a.createdAt).toLocaleString()}</span>
                      {a.escalatedTo && (
                        <span className="text-red-700 font-semibold">Escalated: {a.escalatedTo}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {a.status === "open" && (
                      <button
                        type="button"
                        onClick={() => updateAlert(a.id, "acknowledged")}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                      >
                        {t("safety.acknowledge")}
                      </button>
                    )}
                    {a.status !== "escalated" && a.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={() =>
                          updateAlert(a.id, "escalated", "Supervising Medical Officer / Nearest PHC")
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        {t("safety.escalate")}
                      </button>
                    )}
                    {a.status !== "resolved" && (
                      <button
                        type="button"
                        disabled={!canResolve}
                        title={canResolve ? "" : "Requires Supervisor or Admin role"}
                        onClick={() => updateAlert(a.id, "resolved")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("safety.resolve")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedAudit(expandedAudit === a.id ? null : a.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" />
                      {t("safety.auditHistory")} ({a.auditHistory?.length || 0})
                    </button>
                  </div>
                </div>

                {expandedAudit === a.id && (
                  <div className="border-t border-slate-100 pt-3 space-y-1.5">
                    {(a.auditHistory || []).map((log) => (
                      <div
                        key={log.id}
                        className="text-xs text-slate-600 flex flex-wrap justify-between gap-2 bg-slate-50 rounded-lg px-3 py-2"
                      >
                        <span>
                          <strong className="uppercase text-slate-800">{log.action}</strong> —{" "}
                          {log.details} ({log.actorName})
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "simulator" && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <form onSubmit={runDeterministicCheck} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t("visits.patient")}
              </label>
              <select
                value={simForm.patientId}
                onChange={(e) => setSimForm({ ...simForm, patientId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">General Field Check</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.patientCode} · {p.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t("visits.temperature")}
              </label>
              <input
                type="number"
                step="0.1"
                value={simForm.temperatureC}
                onChange={(e) => setSimForm({ ...simForm, temperatureC: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t("visits.systolicBp")}
              </label>
              <input
                type="number"
                value={simForm.systolicBp}
                onChange={(e) => setSimForm({ ...simForm, systolicBp: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t("visits.spo2")}
              </label>
              <input
                type="number"
                value={simForm.spo2}
                onChange={(e) => setSimForm({ ...simForm, spo2: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simForm.persist}
                  onChange={(e) => setSimForm({ ...simForm, persist: e.target.checked })}
                />
                {t("safety.persistAlert")}
              </label>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t("visits.symptoms")}
              </label>
              <input
                value={simForm.symptomsText}
                onChange={(e) => setSimForm({ ...simForm, symptomsText: e.target.value })}
                placeholder="Try: vaginal bleeding, రక్తస్రావం, दौरे, blurred vision, నీళ్ల విరేచనాలు"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                disabled={evaluating}
                className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" />
                {evaluating ? "Evaluating..." : t("safety.evaluateNow")}
              </button>
            </div>
          </form>

          {simResults !== null && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Deterministic Rule Engine Output (usesLlm: false) — {simResults.length} Triggered
              </div>
              {simResults.length === 0 ? (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
                  No synthetic demo safety rules triggered for the entered values.
                </div>
              ) : (
                simResults.map((r) => (
                  <div
                    key={r.ruleCode}
                    className={`rounded-xl border p-4 space-y-1 ${severityStyles(r.severity)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">
                        {r.ruleCode}: {r.name}
                      </span>
                      <span className="text-xs font-bold uppercase">{r.severity.replace("_", " ")}</span>
                    </div>
                    <p className="text-xs">
                      <strong>Matched:</strong> {r.matchedReason}
                    </p>
                    <p className="text-xs">
                      <strong>Action:</strong> {r.recommendedAction}
                    </p>
                    <p className="text-[11px] opacity-80">{r.disclaimer}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {subTab === "rules" && (
        <div className="grid md:grid-cols-2 gap-4">
          {rules.map((r) => (
            <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span className="font-bold text-sm text-slate-900">{r.name}</span>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${severityStyles(r.severity)}`}
                >
                  {r.severity.replace("_", " ")}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                {r.ruleCode} · v{r.version} · Category: {r.category}
              </div>
              <p className="text-xs text-slate-700">{r.description}</p>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11px] font-mono text-slate-700 overflow-x-auto">
                {JSON.stringify(r.conditionJson)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
