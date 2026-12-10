"use client";

import React, { useState } from "react";
import { CalendarCheck, Clock, Plus, CheckCircle2, ShieldAlert, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { enqueueOfflineMutation } from "@/lib/offline/sync";
import type { FollowUpRecord, PatientRecord, VisitRecord } from "./types";

interface VisitsModuleProps {
  visits: VisitRecord[];
  followUps: FollowUpRecord[];
  patients: PatientRecord[];
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

export function VisitsModule({
  visits,
  followUps,
  patients,
  isOffline,
  onRefresh,
  onNotify,
}: VisitsModuleProps) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<"visits" | "followups">("visits");
  const [visitModal, setVisitModal] = useState(false);
  const [followModal, setFollowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [visitForm, setVisitForm] = useState(() => ({
    patientId: patients[0] ? String(patients[0].id) : "",
    visitType: "antenatal",
    status: "completed",
    scheduledAt: new Date().toISOString().slice(0, 16),
    temperatureC: "",
    systolicBp: "",
    diastolicBp: "",
    pulseBpm: "",
    spo2: "",
    weightKg: "",
    symptomsText: "",
    notes: "",
  }));

  const [followForm, setFollowForm] = useState(() => ({
    patientId: patients[0] ? String(patients[0].id) : "",
    title: "",
    dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    priority: "high",
    notes: "",
  }));

  async function submitVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!visitForm.patientId) return;
    setSaving(true);
    const vitalsJson = {
      temperatureC: visitForm.temperatureC ? Number(visitForm.temperatureC) : null,
      systolicBp: visitForm.systolicBp ? Number(visitForm.systolicBp) : null,
      diastolicBp: visitForm.diastolicBp ? Number(visitForm.diastolicBp) : null,
      pulseBpm: visitForm.pulseBpm ? Number(visitForm.pulseBpm) : null,
      spo2: visitForm.spo2 ? Number(visitForm.spo2) : null,
      weightKg: visitForm.weightKg ? Number(visitForm.weightKg) : null,
    };

    const payload = {
      patientId: Number(visitForm.patientId),
      visitType: visitForm.visitType,
      status: visitForm.status,
      scheduledAt: new Date(visitForm.scheduledAt).toISOString(),
      vitalsJson,
      symptomsText: visitForm.symptomsText.trim(),
      notes: visitForm.notes.trim(),
    };

    try {
      if (isOffline) {
        await enqueueOfflineMutation({
          entityType: "visit",
          action: "create",
          payload,
        });
        onNotify(t("app.savedOffline"), "warning");
        setVisitModal(false);
        await onRefresh();
        return;
      }

      const res = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        error?: string;
        triggeredAlerts?: Array<{ title: string; severity: string }>;
      };
      if (!res.ok) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }
      setVisitModal(false);
      if (json.triggeredAlerts && json.triggeredAlerts.length > 0) {
        onNotify(
          `${t("visits.safetyTriggered")} (${json.triggeredAlerts.length} alert(s) logged — see Safety Alerts)`,
          "warning"
        );
      } else {
        onNotify("Visit recorded and persisted.", "success");
      }
      await onRefresh();
    } catch {
      await enqueueOfflineMutation({ entityType: "visit", action: "create", payload });
      onNotify(t("app.savedOffline"), "warning");
      setVisitModal(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function completeVisit(visit: VisitRecord) {
    if (isOffline) {
      await enqueueOfflineMutation({
        entityType: "visit",
        action: "update",
        entityId: visit.id,
        expectedVersion: visit.version,
        payload: { status: "completed" },
      });
      onNotify(t("app.savedOffline"), "warning");
      await onRefresh();
      return;
    }

    const res = await fetch(`/api/visits/${visit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed", expectedVersion: visit.version }),
    });
    if (res.ok) {
      onNotify("Visit marked completed.", "success");
      await onRefresh();
    }
  }

  async function submitFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followForm.patientId || !followForm.title.trim()) return;
    setSaving(true);
    const payload = {
      patientId: Number(followForm.patientId),
      title: followForm.title.trim(),
      dueDate: new Date(followForm.dueDate).toISOString(),
      priority: followForm.priority,
      status: "pending",
      notes: followForm.notes.trim(),
    };
    try {
      if (isOffline) {
        await enqueueOfflineMutation({ entityType: "followup", action: "create", payload });
        onNotify(t("app.savedOffline"), "warning");
        setFollowModal(false);
        await onRefresh();
        return;
      }
      const res = await fetch("/api/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        onNotify(t("app.errorGeneric"), "error");
        return;
      }
      setFollowModal(false);
      onNotify("Follow-up scheduled.", "success");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function completeFollowUp(f: FollowUpRecord) {
    if (isOffline) {
      onNotify("Online connection recommended to close follow-up; queued edits available.", "warning");
      return;
    }
    const res = await fetch(`/api/followups/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed", expectedVersion: f.version }),
    });
    if (res.ok) {
      onNotify("Follow-up completed.", "success");
      await onRefresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("visits.title")}</h2>
          <p className="text-sm text-slate-600">{t("visits.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setVisitForm((prev) => ({
                ...prev,
                patientId: prev.patientId || (patients[0] ? String(patients[0].id) : ""),
              }));
              setVisitModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {t("visits.recordVisit")}
          </button>
          <button
            type="button"
            onClick={() => {
              setFollowForm((prev) => ({
                ...prev,
                patientId: prev.patientId || (patients[0] ? String(patients[0].id) : ""),
              }));
              setFollowModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 px-3.5 py-2 text-sm font-semibold cursor-pointer"
          >
            <Clock className="h-4 w-4" />
            {t("visits.createFollowUp")}
          </button>
        </div>
      </div>

      {/* Subtabs */}
      <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubTab("visits")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
            subTab === "visits" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("visits.tabVisits")} ({visits.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("followups")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
            subTab === "followups" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("visits.tabFollowUps")} ({followUps.length})
        </button>
      </div>

      {subTab === "visits" ? (
        <div className="space-y-3">
          {visits.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
              {t("app.emptyState")}
            </div>
          ) : (
            visits.map((v) => (
              <div
                key={v.id}
                className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CalendarCheck className="h-4 w-4 text-emerald-700" />
                    <span className="font-bold text-slate-900">
                      {v.patientName || `Patient #${v.patientId}`}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                      {v.visitType.replace("_", " ")}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        v.status === "completed"
                          ? "bg-emerald-100 text-emerald-800"
                          : v.status === "missed"
                            ? "bg-red-100 text-red-800"
                            : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {new Date(v.scheduledAt).toLocaleString()} · Worker: {v.workerName || "Field Worker"}
                  </div>
                  {v.vitalsJson && Object.values(v.vitalsJson).some((x) => x !== null && x !== undefined) && (
                    <div className="flex flex-wrap gap-2 pt-1 text-xs">
                      {v.vitalsJson.temperatureC && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">
                          Temp: {v.vitalsJson.temperatureC}°C
                        </span>
                      )}
                      {v.vitalsJson.systolicBp && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">
                          BP: {v.vitalsJson.systolicBp}/{v.vitalsJson.diastolicBp || "—"}
                        </span>
                      )}
                      {v.vitalsJson.spo2 && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">
                          SpO2: {v.vitalsJson.spo2}%
                        </span>
                      )}
                      {v.vitalsJson.pulseBpm && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">
                          Pulse: {v.vitalsJson.pulseBpm} bpm
                        </span>
                      )}
                    </div>
                  )}
                  {v.symptomsText && (
                    <p className="text-xs text-slate-700">
                      <strong>Symptoms:</strong> {v.symptomsText}
                    </p>
                  )}
                  {v.notes && <p className="text-xs text-slate-500">{v.notes}</p>}
                </div>

                {v.status !== "completed" && (
                  <button
                    type="button"
                    onClick={() => completeVisit(v)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3 py-2 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {t("visits.markComplete")}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {followUps.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
              {t("app.emptyState")}
            </div>
          ) : (
            followUps.map((f) => (
              <div
                key={f.id}
                className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 text-sm">{f.title}</span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                        f.priority === "urgent"
                          ? "bg-red-100 text-red-800"
                          : f.priority === "high"
                            ? "bg-orange-100 text-orange-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {f.priority}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        f.status === "completed"
                          ? "bg-emerald-100 text-emerald-800"
                          : f.status === "overdue"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {f.patientName || `Patient #${f.patientId}`} · Due:{" "}
                    {new Date(f.dueDate).toLocaleDateString()}
                  </div>
                  {f.notes && <p className="text-xs text-slate-600 mt-1">{f.notes}</p>}
                </div>

                {f.status !== "completed" && (
                  <button
                    type="button"
                    onClick={() => completeFollowUp(f)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3 py-2 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {t("visits.markComplete")}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Record Visit Modal */}
      {visitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-slate-900">{t("visits.recordVisit")}</h3>
              <button
                type="button"
                onClick={() => setVisitModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                Deterministic safety rules automatically evaluate vitals & EN/TE/HI symptoms upon saving (Synthetic Demo Rules — NOT FOR CLINICAL USE).
              </span>
            </div>

            <form onSubmit={submitVisit} className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.patient")} *
                </label>
                <select
                  required
                  value={visitForm.patientId}
                  onChange={(e) => setVisitForm({ ...visitForm, patientId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.patientCode} · {p.category})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.visitType")}
                </label>
                <select
                  value={visitForm.visitType}
                  onChange={(e) => setVisitForm({ ...visitForm, visitType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="antenatal">Antenatal</option>
                  <option value="postnatal">Postnatal</option>
                  <option value="immunization">Immunization</option>
                  <option value="general_checkup">General Checkup</option>
                  <option value="follow_up">Follow-up</option>
                  <option value="emergency_triage">Emergency Triage</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("app.status")}
                </label>
                <select
                  value={visitForm.status}
                  onChange={(e) => setVisitForm({ ...visitForm, status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="completed">Completed</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="in_progress">In Progress</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.scheduledAt")}
                </label>
                <input
                  type="datetime-local"
                  value={visitForm.scheduledAt}
                  onChange={(e) => setVisitForm({ ...visitForm, scheduledAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.temperature")}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={visitForm.temperatureC}
                  onChange={(e) => setVisitForm({ ...visitForm, temperatureC: e.target.value })}
                  placeholder="37.0"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.systolicBp")}
                </label>
                <input
                  type="number"
                  value={visitForm.systolicBp}
                  onChange={(e) => setVisitForm({ ...visitForm, systolicBp: e.target.value })}
                  placeholder="120"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.diastolicBp")}
                </label>
                <input
                  type="number"
                  value={visitForm.diastolicBp}
                  onChange={(e) => setVisitForm({ ...visitForm, diastolicBp: e.target.value })}
                  placeholder="80"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.spo2")}
                </label>
                <input
                  type="number"
                  value={visitForm.spo2}
                  onChange={(e) => setVisitForm({ ...visitForm, spo2: e.target.value })}
                  placeholder="98"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.pulse")}
                </label>
                <input
                  type="number"
                  value={visitForm.pulseBpm}
                  onChange={(e) => setVisitForm({ ...visitForm, pulseBpm: e.target.value })}
                  placeholder="78"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.weight")}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={visitForm.weightKg}
                  onChange={(e) => setVisitForm({ ...visitForm, weightKg: e.target.value })}
                  placeholder="55"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.symptoms")}
                </label>
                <input
                  value={visitForm.symptomsText}
                  onChange={(e) => setVisitForm({ ...visitForm, symptomsText: e.target.value })}
                  placeholder="e.g. blurred vision, vaginal bleeding, నీళ్ల విరేచనాలు, तेज सिरदर्द"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.notes")}
                </label>
                <textarea
                  rows={2}
                  value={visitForm.notes}
                  onChange={(e) => setVisitForm({ ...visitForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVisitModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  {t("app.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#064E3B] text-white px-5 py-2 text-sm font-semibold cursor-pointer"
                >
                  {saving ? "..." : t("app.save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Follow-Up Modal */}
      {followModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">{t("visits.createFollowUp")}</h3>
              <button
                type="button"
                onClick={() => setFollowModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={submitFollowUp} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.patient")}
                </label>
                <select
                  required
                  value={followForm.patientId}
                  onChange={(e) => setFollowForm({ ...followForm, patientId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.patientCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.followUpTitle")} *
                </label>
                <input
                  required
                  value={followForm.title}
                  onChange={(e) => setFollowForm({ ...followForm, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="e.g. 48-hour hydration check"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("visits.dueDate")}
                  </label>
                  <input
                    type="date"
                    required
                    value={followForm.dueDate}
                    onChange={(e) => setFollowForm({ ...followForm, dueDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("visits.priority")}
                  </label>
                  <select
                    value={followForm.priority}
                    onChange={(e) => setFollowForm({ ...followForm, priority: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.notes")}
                </label>
                <textarea
                  rows={2}
                  value={followForm.notes}
                  onChange={(e) => setFollowForm({ ...followForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFollowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  {t("app.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#064E3B] text-white px-5 py-2 text-sm font-semibold cursor-pointer"
                >
                  {saving ? "..." : t("app.save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
