"use client";

import React, { useState } from "react";
import { Plus, Home, Search, Trash2, Edit2, Droplets, Users, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { enqueueOfflineMutation } from "@/lib/offline/sync";
import type { HouseholdRecord } from "./types";
import type { RiskLevel } from "@/types/schema";

interface HouseholdsModuleProps {
  households: HouseholdRecord[];
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

export function HouseholdsModule({
  households,
  isOffline,
  onRefresh,
  onNotify,
}: HouseholdsModuleProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HouseholdRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    headName: "",
    village: "",
    ward: "Ward 1",
    address: "",
    phone: "",
    waterSource: "Piped Water",
    riskCategory: "low" as RiskLevel,
    notes: "",
  });

  const filtered = households.filter((h) => {
    const q = search.toLowerCase().trim();
    return (
      !q ||
      h.headName.toLowerCase().includes(q) ||
      h.village.toLowerCase().includes(q) ||
      h.householdCode.toLowerCase().includes(q)
    );
  });

  function openCreate() {
    setEditing(null);
    setForm({
      headName: "",
      village: "",
      ward: "Ward 1",
      address: "",
      phone: "",
      waterSource: "Piped Water",
      riskCategory: "low",
      notes: "",
    });
    setModalOpen(true);
  }

  function openEdit(h: HouseholdRecord) {
    setEditing(h);
    setForm({
      headName: h.headName,
      village: h.village,
      ward: h.ward,
      address: h.address,
      phone: h.phone,
      waterSource: h.waterSource,
      riskCategory: h.riskCategory,
      notes: h.notes,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (isOffline) {
        await enqueueOfflineMutation({
          entityType: "household",
          action: editing ? "update" : "create",
          entityId: editing?.id ?? null,
          expectedVersion: editing?.version,
          payload: form,
        });
        onNotify(t("app.savedOffline"), "warning");
        setModalOpen(false);
        await onRefresh();
        return;
      }

      const res = await fetch(editing ? `/api/households/${editing.id}` : "/api/households", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? { ...form, expectedVersion: editing.version } : form),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }
      setModalOpen(false);
      onNotify(editing ? "Household updated." : "Household created.", "success");
      await onRefresh();
    } catch {
      await enqueueOfflineMutation({
        entityType: "household",
        action: editing ? "update" : "create",
        entityId: editing?.id ?? null,
        expectedVersion: editing?.version,
        payload: form,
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
      onNotify("Deletion requires an online connection.", "warning");
      return;
    }
    const res = await fetch(`/api/households/${id}`, { method: "DELETE" });
    if (res.ok) {
      onNotify("Household removed.", "success");
      await onRefresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("households.title")}</h2>
          <p className="text-sm text-slate-600">{t("households.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t("households.addHousehold")}
        </button>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("app.search")}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
          {t("app.emptyState")}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((h) => (
            <div
              key={h.id}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between hover:border-emerald-300 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                      <Home className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{h.headName}</div>
                      <div className="text-xs text-slate-500">
                        {h.householdCode} · {h.village}, {h.ward}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                      h.riskCategory === "high" || h.riskCategory === "critical"
                        ? "bg-orange-100 text-orange-800"
                        : h.riskCategory === "moderate"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {h.riskCategory}
                  </span>
                </div>

                <p className="text-xs text-slate-600 mt-3">{h.address}</p>

                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1">
                    <Droplets className="h-3.5 w-3.5 text-sky-600" />
                    {h.waterSource}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1">
                    <Users className="h-3.5 w-3.5 text-emerald-600" />
                    {h.memberCount ?? 0} {t("households.members")}
                  </span>
                </div>
                {h.notes && (
                  <p className="text-xs text-slate-500 mt-2.5 italic border-t border-slate-100 pt-2">
                    {h.notes}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                <span>v{h.version}</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(h)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(h.id)}
                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editing ? t("app.edit") : t("households.addHousehold")}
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
                  {t("households.headName")} *
                </label>
                <input
                  required
                  value={form.headName}
                  onChange={(e) => setForm({ ...form, headName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("households.village")} *
                </label>
                <input
                  required
                  value={form.village}
                  onChange={(e) => setForm({ ...form, village: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("households.ward")}
                </label>
                <input
                  value={form.ward}
                  onChange={(e) => setForm({ ...form, ward: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("households.address")} *
                </label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("households.waterSource")}
                </label>
                <select
                  value={form.waterSource}
                  onChange={(e) => setForm({ ...form, waterSource: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Piped Water">Piped Water</option>
                  <option value="Borewell">Borewell</option>
                  <option value="Community Tap">Community Tap</option>
                  <option value="Hand Pump">Hand Pump</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("households.riskCategory")}
                </label>
                <select
                  value={form.riskCategory}
                  onChange={(e) => setForm({ ...form, riskCategory: e.target.value as RiskLevel })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="low">{t("patients.low")}</option>
                  <option value="moderate">{t("patients.moderate")}</option>
                  <option value="high">{t("patients.high")}</option>
                  <option value="critical">{t("patients.critical")}</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("households.notes")}
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2">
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
