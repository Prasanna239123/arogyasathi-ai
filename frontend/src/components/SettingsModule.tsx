"use client";

import React, { useState, useEffect, useCallback } from "react";
import { UserCog, Download, Plus, ShieldCheck, Globe } from "lucide-react";
import { useI18n } from "@/i18n";
import type { AppUser } from "./types";
import type { SupportedLanguage, UserRole } from "@/types/schema";

interface SettingsModuleProps {
  user: AppUser;
  onUserUpdated: (user: AppUser) => void;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

export function SettingsModule({ user, onUserUpdated, onNotify }: SettingsModuleProps) {
  const { language, setLanguage, t } = useI18n();
  const isAdmin = user.role === "admin";
  const [assignedArea, setAssignedArea] = useState(user.assignedArea);
  const [savingProfile, setSavingProfile] = useState(false);

  const [allUsers, setAllUsers] = useState<AppUser[]>([]);
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "health_worker" as UserRole,
    assignedArea: "Sector 5 - Rural Demo",
    preferredLanguage: "en" as SupportedLanguage,
  });

  const loadUsers = useCallback(async () => {
    const res = await fetch("/api/users");
    if (res.ok) {
      const json = (await res.json()) as { users: AppUser[] };
      setAllUsers(json.users || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadUsers();
    });
    return () => {
      active = false;
    };
  }, [loadUsers]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLanguage: language, assignedArea }),
      });
      const json = (await res.json()) as { user?: AppUser; error?: string };
      if (!res.ok || !json.user) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }
      onUserUpdated(json.user);
      onNotify("Profile and language preferences saved.", "success");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      onNotify(json.error || t("app.errorGeneric"), "error");
      return;
    }
    setNewUser({
      name: "",
      email: "",
      password: "",
      role: "health_worker",
      assignedArea: "Sector 5 - Rural Demo",
      preferredLanguage: "en",
    });
    onNotify("User account created with salted scrypt password hash.", "success");
    await loadUsers();
  }

  async function updateUserRole(id: number, role: UserRole) {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    if (res.ok) {
      onNotify("User role updated.", "success");
      await loadUsers();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">{t("settings.title")}</h2>
        <p className="text-sm text-slate-600">{t("settings.subtitle")}</p>
      </div>

      {/* Profile & Language Preferences */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900 mb-4">
          <Globe className="h-4 w-4 text-emerald-700" />
          {t("settings.profileSection")}
        </div>
        <form onSubmit={saveProfile} className="grid md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Account</label>
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-800">
              {user.name} ({user.role})
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t("patients.preferredLanguage")}
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="en">English</option>
              <option value="te">తెలుగు (Telugu)</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Assigned Area</label>
            <input
              value={assignedArea}
              onChange={(e) => setAssignedArea(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              {savingProfile ? "..." : t("app.save")}
            </button>
          </div>
        </form>
      </div>

      {/* Release Deliverables & ZIP Download */}
      <div className="bg-emerald-50/60 rounded-xl border border-emerald-200 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-sm text-emerald-950">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            {t("settings.deliverables")}
          </div>
          <p className="text-xs text-emerald-900">
            Includes complete verified source code, Windows setup README, .env.example, FINAL_TEST_REPORT.md, FINAL_FEATURE_AUDIT.md, KNOWN_LIMITATIONS.md, and HACKATHON_DEMO_GUIDE.md (excluding node_modules, caches, and secrets).
          </p>
        </div>
        <a
          href="/downloads/arogyasathi-ai-final-complete.zip"
          download="arogyasathi-ai-final-complete.zip"
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-semibold shrink-0"
        >
          <Download className="h-4 w-4" />
          {t("settings.downloadZip")}
        </a>
      </div>

      {/* RBAC User Management */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
          <UserCog className="h-4 w-4 text-emerald-700" />
          {t("settings.userManagement")}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Area</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Language</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{u.name}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{u.email}</td>
                  <td className="py-2.5 px-3 text-slate-600">{u.assignedArea}</td>
                  <td className="py-2.5 px-3">
                    {isAdmin ? (
                      <select
                        value={u.role}
                        onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        <option value="health_worker">health_worker</option>
                        <option value="supervisor">supervisor</option>
                        <option value="protocol_reviewer">protocol_reviewer</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">{u.role}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 uppercase">{u.preferredLanguage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isAdmin && (
          <form
            onSubmit={handleCreateUser}
            className="pt-4 border-t border-slate-200 grid sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            <input
              required
              placeholder="Full Name"
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              type="email"
              placeholder="Email address"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="health_worker">Health Worker</option>
              <option value="supervisor">Supervisor</option>
              <option value="protocol_reviewer">Protocol Reviewer</option>
              <option value="admin">Admin</option>
            </select>
            <input
              placeholder="Assigned Area"
              value={newUser.assignedArea}
              onChange={(e) => setNewUser({ ...newUser, assignedArea: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t("settings.createUser")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
