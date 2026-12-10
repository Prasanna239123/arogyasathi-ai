"use client";

import React, { useState } from "react";
import { Plus, Search, Trash2, Edit2, UserCheck, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { enqueueOfflineMutation } from "@/lib/offline/sync";
import type { HouseholdRecord, PatientRecord } from "./types";
import type { RiskLevel, SupportedLanguage } from "@/types/schema";

interface PatientsModuleProps {
  patients: PatientRecord[];
  households: HouseholdRecord[];
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

export function PatientsModule({
  patients,
  households,
  isOffline,
  onRefresh,
  onNotify,
}: PatientsModuleProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PatientRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    age: "28",
    gender: "female",
    category: "maternal",
    riskLevel: "moderate" as RiskLevel,
    householdId: "",
    bloodGroup: "O+",
    phone: "",
    preferredLanguage: "te" as SupportedLanguage,
    knownConditions: "",
  });

  const filtered = patients.filter((p) => {
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      p.fullName.toLowerCase().includes(q) ||
      p.patientCode.toLowerCase().includes(q) ||
      (p.knownConditions || "").toLowerCase().includes(q);
    const matchesCat = categoryFilter === "all" || p.category === categoryFilter;
    const matchesRisk = riskFilter === "all" || p.riskLevel === riskFilter;
    return matchesSearch && matchesCat && matchesRisk;
  });

  function openCreate() {
    setEditing(null);
    setForm({
      fullName: "",
      age: "28",
      gender: "female",
      category: "maternal",
      riskLevel: "moderate",
      householdId: households[0] ? String(households[0].id) : "",
      bloodGroup: "O+",
      phone: "",
      preferredLanguage: "te",
      knownConditions: "",
    });
    setModalOpen(true);
  }

  function openEdit(p: PatientRecord) {
    setEditing(p);
    setForm({
      fullName: p.fullName,
      age: String(p.age),
      gender: p.gender,
      category: p.category,
      riskLevel: p.riskLevel,
      householdId: p.householdId ? String(p.householdId) : "",
      bloodGroup: p.bloodGroup,
      phone: p.phone,
      preferredLanguage: p.preferredLanguage,
      knownConditions: p.knownConditions,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fullName.trim()) return;
    setSaving(true);
    const payload = {
      fullName: form.fullName.trim(),
      age: Math.max(0, Math.min(120, Number(form.age) || 0)),
      gender: form.gender,
      category: form.category,
      riskLevel: form.riskLevel,
      householdId: form.householdId ? Number(form.householdId) : null,
      bloodGroup: form.bloodGroup.trim() || "Unknown",
      phone: form.phone.trim(),
      preferredLanguage: form.preferredLanguage,
      knownConditions: form.knownConditions.trim(),
    };

    try {
      if (isOffline) {
        await enqueueOfflineMutation({
          entityType: "patient",
          action: editing ? "update" : "create",
          entityId: editing?.id ?? null,
          expectedVersion: editing?.version,
          payload,
        });
        onNotify(t("app.savedOffline"), "warning");
        setModalOpen(false);
        await onRefresh();
        return;
      }

      const res = await fetch(editing ? `/api/patients/${editing.id}` : "/api/patients", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? { ...payload, expectedVersion: editing.version } : payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }
      setModalOpen(false);
      onNotify(editing ? "Patient record updated." : "Patient registered successfully.", "success");
      await onRefresh();
    } catch {
      await enqueueOfflineMutation({
        entityType: "patient",
        action: editing ? "update" : "create",
        entityId: editing?.id ?? null,
        expectedVersion: editing?.version,
        payload,
      });
      onNotify(t("app.savedOffline"), "warning");
      setModalOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (isOffline) {
      onNotify("Deletion requires an online connection to protect referential integrity.", "warning");
      return;
    }
    const res = await fetch(`/api/patients/${id}`, { method: "DELETE" });
    if (res.ok) {
      onNotify("Patient deleted.", "success");
      await onRefresh();
    } else {
      onNotify(t("app.errorGeneric"), "error");
    }
  }

  const riskStyle = (risk: string) => {
    switch (risk) {
      case "critical":
        return "bg-red-100 text-red-800";
      case "high":
        return "bg-orange-100 text-orange-800";
      case "moderate":
        return "bg-amber-100 text-amber-800";
      default:
        return "bg-emerald-100 text-emerald-800";
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("patients.title")}</h2>
          <p className="text-sm text-slate-600">{t("patients.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold shadow-xs transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t("patients.addPatient")}
        </button>
      </div>

      {/* Filters */}
      <div className="grid sm:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("app.search")}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="all">{t("patients.filterCategory")}: {t("patients.all")}</option>
          <option value="maternal">{t("patients.maternal")}</option>
          <option value="pediatric">{t("patients.pediatric")}</option>
          <option value="chronic">{t("patients.chronic")}</option>
          <option value="elderly">{t("patients.elderly")}</option>
          <option value="general">{t("patients.general")}</option>
        </select>
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="all">{t("patients.filterRisk")}: {t("patients.all")}</option>
          <option value="critical">{t("patients.critical")}</option>
          <option value="high">{t("patients.high")}</option>
          <option value="moderate">{t("patients.moderate")}</option>
          <option value="low">{t("patients.low")}</option>
        </select>
      </div>

      {/* Patients Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">{t("app.emptyState")}</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">{t("patients.fullName")}</th>
                <th className="py-3 px-4">{t("patients.category")}</th>
                <th className="py-3 px-4">{t("patients.riskLevel")}</th>
                <th className="py-3 px-4">{t("patients.household")}</th>
                <th className="py-3 px-4">{t("patients.knownConditions")}</th>
                <th className="py-3 px-4 text-right">{t("app.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900 flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      {p.fullName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {p.patientCode} · {p.age}y · {p.gender} · {p.preferredLanguage.toUpperCase()}
                    </div>
                  </td>
                  <td className="py-3 px-4 capitalize text-slate-700">{p.category}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${riskStyle(p.riskLevel)}`}>
                      {p.riskLevel}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {p.householdCode || "—"} {p.village ? `(${p.village})` : ""}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                    {p.knownConditions || "—"}
                  </td>
                  <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                      title={t("app.edit")}
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                      title={t("app.delete")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add / Edit Patient Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editing ? t("app.edit") : t("patients.addPatient")}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.fullName")} *
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="e.g. Padma Kumari (Synthetic)"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.age")} *
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.gender")}
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="female">{t("patients.female")}</option>
                  <option value="male">{t("patients.male")}</option>
                  <option value="other">{t("patients.other")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.category")}
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="maternal">{t("patients.maternal")}</option>
                  <option value="pediatric">{t("patients.pediatric")}</option>
                  <option value="chronic">{t("patients.chronic")}</option>
                  <option value="elderly">{t("patients.elderly")}</option>
                  <option value="general">{t("patients.general")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.riskLevel")}
                </label>
                <select
                  value={form.riskLevel}
                  onChange={(e) => setForm({ ...form, riskLevel: e.target.value as RiskLevel })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="low">{t("patients.low")}</option>
                  <option value="moderate">{t("patients.moderate")}</option>
                  <option value="high">{t("patients.high")}</option>
                  <option value="critical">{t("patients.critical")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.household")}
                </label>
                <select
                  value={form.householdId}
                  onChange={(e) => setForm({ ...form, householdId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">—</option>
                  {households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.householdCode} — {h.headName} ({h.village})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.preferredLanguage")}
                </label>
                <select
                  value={form.preferredLanguage}
                  onChange={(e) =>
                    setForm({ ...form, preferredLanguage: e.target.value as SupportedLanguage })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="en">English</option>
                  <option value="te">తెలుగు (Telugu)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.bloodGroup")}
                </label>
                <input
                  value={form.bloodGroup}
                  onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.phone")}
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="90000-00000"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("patients.knownConditions")}
                </label>
                <textarea
                  rows={2}
                  value={form.knownConditions}
                  onChange={(e) => setForm({ ...form, knownConditions: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  {t("app.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-5 py-2 text-sm font-semibold cursor-pointer"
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
