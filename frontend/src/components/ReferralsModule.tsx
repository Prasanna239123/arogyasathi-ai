"use client";

import React, { useState } from "react";
import { Building2, Plus, Send, Ambulance, Clock, MapPin, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { enqueueOfflineMutation } from "@/lib/offline/sync";
import type { FacilityRecord, PatientRecord, ReferralRecord } from "./types";

interface ReferralsModuleProps {
  referrals: ReferralRecord[];
  facilities: FacilityRecord[];
  patients: PatientRecord[];
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

export function ReferralsModule({
  referrals,
  facilities,
  patients,
  isOffline,
  onRefresh,
  onNotify,
}: ReferralsModuleProps) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<"referrals" | "facilities">("referrals");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    patientId: patients[0] ? String(patients[0].id) : "",
    facilityId: facilities[0] ? String(facilities[0].id) : "",
    urgency: "urgent",
    reason: "",
    transportArranged: false,
    outcomeNotes: "",
  });

  async function submitReferral(e: React.FormEvent) {
    e.preventDefault();
    if (!form.patientId || !form.facilityId || !form.reason.trim()) return;
    setSaving(true);
    const payload = {
      patientId: Number(form.patientId),
      facilityId: Number(form.facilityId),
      urgency: form.urgency,
      reason: form.reason.trim(),
      transportArranged: form.transportArranged,
      outcomeNotes: form.outcomeNotes.trim(),
    };
    try {
      if (isOffline) {
        await enqueueOfflineMutation({ entityType: "referral", action: "create", payload });
        onNotify(t("app.savedOffline"), "warning");
        setModalOpen(false);
        await onRefresh();
        return;
      }

      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        onNotify(t("app.errorGeneric"), "error");
        return;
      }
      setModalOpen(false);
      onNotify("Referral created and logged.", "success");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(ref: ReferralRecord, nextStatus: string) {
    if (isOffline) {
      onNotify("Status transition requires online connectivity.", "warning");
      return;
    }
    const res = await fetch(`/api/referrals/${ref.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus, expectedVersion: ref.version }),
    });
    if (res.ok) {
      onNotify(`Referral status updated to ${nextStatus}.`, "success");
      await onRefresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("referrals.title")}</h2>
          <p className="text-sm text-slate-600">{t("referrals.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              patientId: prev.patientId || (patients[0] ? String(patients[0].id) : ""),
              facilityId: prev.facilityId || (facilities[0] ? String(facilities[0].id) : ""),
            }));
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t("referrals.createReferral")}
        </button>
      </div>

      <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubTab("referrals")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
            subTab === "referrals" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("referrals.tabReferrals")} ({referrals.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("facilities")}
          className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
            subTab === "facilities" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
          }`}
        >
          {t("referrals.tabFacilities")} ({facilities.length})
        </button>
      </div>

      {subTab === "referrals" ? (
        <div className="space-y-3">
          {referrals.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
              {t("app.emptyState")}
            </div>
          ) : (
            referrals.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Send className="h-4 w-4 text-emerald-700" />
                    <span className="font-bold text-slate-900">
                      {r.patientName || `Patient #${r.patientId}`}
                    </span>
                    <span className="text-slate-400">→</span>
                    <span className="font-semibold text-emerald-800">
                      {r.facilityName || `Facility #${r.facilityId}`}
                    </span>
                    <span
                      className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        r.urgency === "emergency"
                          ? "bg-red-100 text-red-800"
                          : r.urgency === "urgent"
                            ? "bg-orange-100 text-orange-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {r.urgency}
                    </span>
                    <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      {r.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{r.reason}</p>
                  <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap">
                    <span>{new Date(r.createdAt).toLocaleString()}</span>
                    {r.transportArranged && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Ambulance className="h-3.5 w-3.5" />
                        {t("referrals.transportArranged")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {["accepted", "in_transit", "completed"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={r.status === st}
                      onClick={() => updateStatus(r, st)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        r.status === st
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
                      }`}
                    >
                      {st.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {facilities.map((fac) => (
            <div
              key={fac.id}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{fac.name}</div>
                      <div className="text-xs text-slate-500">
                        {fac.facilityType} · {fac.district}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                    {fac.distanceKm} {t("referrals.distanceKm")}
                  </span>
                </div>

                <p className="text-xs text-slate-600 mt-3 flex items-start gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{fac.address}</span>
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {fac.hasAmbulance && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      <Ambulance className="h-3 w-3" /> {t("referrals.ambulance")}
                    </span>
                  )}
                  {fac.has24x7Emergency && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                      <Clock className="h-3 w-3" /> {t("referrals.emergency24x7")}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  {(fac.servicesJson || []).map((svc) => (
                    <span
                      key={svc}
                      className="text-[11px] rounded bg-slate-100 text-slate-700 px-2 py-0.5"
                    >
                      {svc}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                Contact: <span className="font-mono">{fac.phone}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">{t("referrals.createReferral")}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={submitReferral} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("visits.patient")}
                </label>
                <select
                  required
                  value={form.patientId}
                  onChange={(e) => setForm({ ...form, patientId: e.target.value })}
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
                  {t("referrals.facility")}
                </label>
                <select
                  required
                  value={form.facilityId}
                  onChange={(e) => setForm({ ...form, facilityId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.facilityType} · {f.distanceKm} km)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("referrals.urgency")}
                </label>
                <select
                  value={form.urgency}
                  onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="routine">{t("referrals.routine")}</option>
                  <option value="urgent">{t("referrals.urgent")}</option>
                  <option value="emergency">{t("referrals.emergency")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("referrals.reason")} *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.transportArranged}
                  onChange={(e) => setForm({ ...form, transportArranged: e.target.checked })}
                  className="rounded border-slate-300"
                />
                {t("referrals.transportArranged")}
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
