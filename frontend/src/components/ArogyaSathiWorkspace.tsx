"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  LayoutDashboard,
  Users,
  Home,
  CalendarCheck,
  Send,
  Bot,
  BookOpen,
  ShieldAlert,
  CloudOff,
  BarChart3,
  Gauge,
  Settings,
  LogOut,
  Wifi,
  WifiOff,
  Menu,
  X,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { useI18n } from "@/i18n";
import type { SupportedLanguage } from "@/types/schema";
import {
  getPendingCount,
  loadOfflineSnapshot,
  pullFreshOfflineSnapshot,
  pushSyncQueue,
} from "@/lib/offline/sync";
import { BrandMark } from "./BrandMark";
import { LoginView } from "./LoginView";
import { DashboardModule } from "./DashboardModule";
import { PatientsModule } from "./PatientsModule";
import { HouseholdsModule } from "./HouseholdsModule";
import { VisitsModule } from "./VisitsModule";
import { ReferralsModule } from "./ReferralsModule";
import { AssistantModule } from "./AssistantModule";
import { KnowledgeBaseModule } from "./KnowledgeBaseModule";
import { SafetyModule } from "./SafetyModule";
import { OfflineSyncModule } from "./OfflineSyncModule";
import { SupervisorModule } from "./SupervisorModule";
import { EvaluationModule } from "./EvaluationModule";
import { SettingsModule } from "./SettingsModule";
import type {
  ActiveTab,
  AnalyticsPayload,
  AppUser,
  FacilityRecord,
  FollowUpRecord,
  HouseholdRecord,
  PatientRecord,
  ProtocolDocRecord,
  ReferralRecord,
  SafetyAlertRecord,
  SafetyRuleRecord,
  VisitRecord,
} from "./types";

export function ArogyaSathiWorkspace() {
  const { language, setLanguage, t } = useI18n();
  const [user, setUser] = useState<AppUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Offline / PWA state
  const [browserOffline, setBrowserOffline] = useState(false);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const isOffline = browserOffline || simulateOffline;
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastCacheSync, setLastCacheSync] = useState<string | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);

  // Live domain data
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [households, setHouseholds] = useState<HouseholdRecord[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([]);
  const [facilities, setFacilities] = useState<FacilityRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlertRecord[]>([]);
  const [safetyRules, setSafetyRules] = useState<SafetyRuleRecord[]>([]);
  const [documents, setDocuments] = useState<ProtocolDocRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "warning" | "error";
  } | null>(null);

  const notify = useCallback(
    (message: string, tone: "success" | "warning" | "error" = "success") => {
      setToast({ message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 5000);
    },
    []
  );

  // Register PWA Service Worker & listen to real online/offline transitions
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setBrowserOffline(!navigator.onLine);
    });

    const handleOnline = () => setBrowserOffline(false);
    const handleOffline = () => setBrowserOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-fatal in dev or restricted iframe environments
      });
    }

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Check current session on mount
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; user?: AppUser | null }) => {
        if (data.authenticated && data.user) {
          setUser(data.user);
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  const refreshAllData = useCallback(async () => {
    const count = await getPendingCount();
    setPendingSyncCount(count);

    if (isOffline) {
      const snap = await loadOfflineSnapshot();
      if (snap) {
        setLastCacheSync(snap.syncedAt);
        const d = snap.data;
        if (Array.isArray(d.patients)) setPatients(d.patients as PatientRecord[]);
        if (Array.isArray(d.households)) setHouseholds(d.households as HouseholdRecord[]);
        if (Array.isArray(d.visits)) setVisits(d.visits as VisitRecord[]);
        if (Array.isArray(d.followUps)) setFollowUps(d.followUps as FollowUpRecord[]);
        if (Array.isArray(d.facilities)) setFacilities(d.facilities as FacilityRecord[]);
        if (Array.isArray(d.referrals)) setReferrals(d.referrals as ReferralRecord[]);
        if (Array.isArray(d.safetyAlerts)) setSafetyAlerts(d.safetyAlerts as SafetyAlertRecord[]);
        if (Array.isArray(d.safetyRules)) setSafetyRules(d.safetyRules as SafetyRuleRecord[]);
      }
      return;
    }

    try {
      const [pRes, hRes, vRes, fRes, facRes, rRes, aRes, rulesRes, dRes, anRes] = await Promise.all([
        fetch("/api/patients"),
        fetch("/api/households"),
        fetch("/api/visits"),
        fetch("/api/followups"),
        fetch("/api/facilities"),
        fetch("/api/referrals"),
        fetch("/api/safety/alerts"),
        fetch("/api/safety/rules"),
        fetch("/api/documents"),
        fetch("/api/supervisor/analytics"),
      ]);

      if (pRes.ok) setPatients(((await pRes.json()) as { patients: PatientRecord[] }).patients || []);
      if (hRes.ok)
        setHouseholds(((await hRes.json()) as { households: HouseholdRecord[] }).households || []);
      if (vRes.ok) setVisits(((await vRes.json()) as { visits: VisitRecord[] }).visits || []);
      if (fRes.ok)
        setFollowUps(((await fRes.json()) as { followUps: FollowUpRecord[] }).followUps || []);
      if (facRes.ok)
        setFacilities(((await facRes.json()) as { facilities: FacilityRecord[] }).facilities || []);
      if (rRes.ok)
        setReferrals(((await rRes.json()) as { referrals: ReferralRecord[] }).referrals || []);
      if (aRes.ok)
        setSafetyAlerts(((await aRes.json()) as { alerts: SafetyAlertRecord[] }).alerts || []);
      if (rulesRes.ok)
        setSafetyRules(((await rulesRes.json()) as { rules: SafetyRuleRecord[] }).rules || []);
      if (dRes.ok)
        setDocuments(((await dRes.json()) as { documents: ProtocolDocRecord[] }).documents || []);
      if (anRes.ok) setAnalytics((await anRes.json()) as AnalyticsPayload);

      // Update local IndexedDB cache snapshot in background
      const snapRes = await pullFreshOfflineSnapshot();
      if (snapRes.ok && snapRes.syncedAt) {
        setLastCacheSync(snapRes.syncedAt);
      }
    } catch {
      const snap = await loadOfflineSnapshot();
      if (snap) {
        setLastCacheSync(snap.syncedAt);
      }
    }
  }, [isOffline]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void refreshAllData();
    });
    return () => {
      active = false;
    };
  }, [user, refreshAllData]);

  // Automatic sync when connectivity returns!
  useEffect(() => {
    if (isOffline || !user || pendingSyncCount <= 0) return;
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setSyncingNow(true);
      try {
        const res = await pushSyncQueue();
        if (!active) return;
        if (res.syncedCount > 0) {
          notify(`Reconnected: automatically synced ${res.syncedCount} offline record(s).`, "success");
        } else if (res.conflictCount > 0) {
          notify(
            `${res.conflictCount} sync conflict(s) detected. Open Offline & Sync to resolve.`,
            "warning"
          );
        }
        await refreshAllData();
      } finally {
        if (active) setSyncingNow(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isOffline, user, pendingSyncCount, notify, refreshAllData]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setActiveTab("dashboard");
  }

  async function handleHeaderSyncNow() {
    if (isOffline) {
      notify("Reconnect online to synchronize pending offline records.", "warning");
      return;
    }
    setSyncingNow(true);
    try {
      const res = await pushSyncQueue();
      await refreshAllData();
      if (res.conflictCount > 0) {
        notify(`${res.conflictCount} conflict(s) need review in Offline & Sync.`, "warning");
        setActiveTab("offline");
      } else {
        notify(`Synchronization complete (${res.syncedCount} synced).`, "success");
      }
    } finally {
      setSyncingNow(false);
    }
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <BrandMark size={48} />
        <p className="text-sm font-semibold text-slate-600">{t("app.loading")}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onLoginSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          if (loggedInUser.preferredLanguage) {
            setLanguage(loggedInUser.preferredLanguage);
          }
        }}
      />
    );
  }

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { id: "patients", label: t("nav.patients"), icon: Users, badge: patients.length },
    { id: "households", label: t("nav.households"), icon: Home },
    { id: "visits", label: t("nav.visits"), icon: CalendarCheck },
    { id: "referrals", label: t("nav.referrals"), icon: Send },
    { id: "assistant", label: t("nav.assistant"), icon: Bot },
    { id: "knowledge", label: t("nav.knowledge"), icon: BookOpen },
    {
      id: "safety",
      label: t("nav.safety"),
      icon: ShieldAlert,
      badge: safetyAlerts.filter((a) => a.status === "open" || a.status === "escalated").length,
    },
    {
      id: "offline",
      label: t("nav.offline"),
      icon: CloudOff,
      badge: pendingSyncCount > 0 ? pendingSyncCount : undefined,
    },
    { id: "supervisor", label: t("nav.supervisor"), icon: BarChart3 },
    { id: "evaluation", label: t("nav.evaluation"), icon: Gauge },
    { id: "settings", label: t("nav.settings"), icon: Settings },
  ];

  const openAlertsBadge = safetyAlerts.filter(
    (a) => a.status === "open" || a.status === "escalated"
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Persistent Synthetic Demo Disclaimer Bar */}
      <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 text-[11px] font-medium text-amber-950 flex items-center justify-center gap-2 text-center">
        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
        <span>{t("app.demoBanner")}</span>
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 bg-[#064E3B] text-white flex-col justify-between">
          <div>
            <div className="p-5 border-b border-emerald-800/80 flex items-center gap-3">
              <BrandMark size={38} />
              <div className="min-w-0">
                <div className="font-bold text-base tracking-tight truncate">{t("app.name")}</div>
                <div className="text-[11px] text-emerald-200 truncate">{t("app.tagline")}</div>
              </div>
            </div>

            <nav className="p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-emerald-500/25 text-white border border-emerald-400/40"
                        : "text-emerald-100/85 hover:bg-emerald-900/70"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0 text-emerald-300" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          item.id === "safety"
                            ? "bg-red-500 text-white"
                            : item.id === "offline"
                              ? "bg-amber-400 text-slate-950"
                              : "bg-emerald-900 text-emerald-200"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-emerald-800/80 space-y-3">
            <div className="text-xs">
              <div className="font-semibold text-white truncate">{user.name}</div>
              <div className="text-[11px] text-emerald-200 capitalize">
                {user.role.replace("_", " ")} · {user.assignedArea}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-900/80 hover:bg-emerald-950 text-emerald-100 py-2 text-xs font-semibold transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t("app.signOut")}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-72 bg-[#064E3B] text-white flex flex-col justify-between p-4 overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-emerald-800">
                  <div className="flex items-center gap-2.5">
                    <BrandMark size={32} />
                    <span className="font-bold text-sm">{t("app.name")}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 text-emerald-200 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="mt-3 space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                          activeTab === item.id ? "bg-emerald-500/25 text-white" : "text-emerald-100"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-emerald-300" />
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-900 py-2 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("app.signOut")}
              </button>
            </div>
            <div
              className="flex-1 bg-slate-900/50"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="hidden sm:block">
                <div className="text-xs font-bold text-emerald-900">{t("app.tagline")}</div>
                <div className="text-[11px] text-slate-500">
                  {user.name} · <span className="capitalize">{user.role.replace("_", " ")}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Online / Simulate Offline Control */}
              <button
                type="button"
                onClick={() => setSimulateOffline((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition cursor-pointer ${
                  isOffline
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                }`}
                title="Toggle simulated offline mode to test IndexedDB queueing"
              >
                {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                <span>{isOffline ? t("app.offlineMode") : t("app.onlineMode")}</span>
              </button>

              {/* Pending Sync Badge & Quick Sync */}
              {pendingSyncCount > 0 && (
                <button
                  type="button"
                  disabled={syncingNow || isOffline}
                  onClick={handleHeaderSyncNow}
                  className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-900 border border-orange-300 px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? "animate-spin" : ""}`} />
                  <span>
                    {pendingSyncCount} {t("app.pendingSync")}
                  </span>
                </button>
              )}

              {/* Alert Shortcut */}
              {openAlertsBadge > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("safety")}
                  className="hidden md:inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 text-red-800 px-2.5 py-1 text-xs font-semibold cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
                  {openAlertsBadge}
                </button>
              )}

              {/* Global Multilingual Switcher (EN / తెలుగు / हिन्दी) */}
              <div
                className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200"
                role="group"
                aria-label="Language Switcher"
              >
                {(
                  [
                    { code: "en", label: "EN" },
                    { code: "te", label: "తెలుగు" },
                    { code: "hi", label: "हिन्दी" },
                  ] as Array<{ code: SupportedLanguage; label: string }>
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                      language === item.code
                        ? "bg-[#064E3B] text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-200/70"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </header>

          {/* Toast Notification */}
          {toast && (
            <div className="px-4 lg:px-6 pt-3">
              <div
                className={`rounded-xl px-4 py-2.5 text-xs font-semibold border flex items-center justify-between gap-2 ${
                  toast.tone === "error"
                    ? "bg-red-50 border-red-300 text-red-900"
                    : toast.tone === "warning"
                      ? "bg-amber-50 border-amber-300 text-amber-900"
                      : "bg-emerald-50 border-emerald-300 text-emerald-900"
                }`}
              >
                <span>{toast.message}</span>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="p-0.5 hover:opacity-70 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Active Module Container */}
          <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
            {activeTab === "dashboard" && (
              <DashboardModule
                analytics={analytics}
                alerts={safetyAlerts}
                visits={visits}
                pendingSyncCount={pendingSyncCount}
                lastCacheSync={lastCacheSync}
                isOffline={isOffline}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === "patients" && (
              <PatientsModule
                patients={patients}
                households={households}
                isOffline={isOffline}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "households" && (
              <HouseholdsModule
                households={households}
                isOffline={isOffline}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "visits" && (
              <VisitsModule
                visits={visits}
                followUps={followUps}
                patients={patients}
                isOffline={isOffline}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "referrals" && (
              <ReferralsModule
                referrals={referrals}
                facilities={facilities}
                patients={patients}
                isOffline={isOffline}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "assistant" && (
              <AssistantModule isOffline={isOffline} onNotify={notify} />
            )}

            {activeTab === "knowledge" && (
              <KnowledgeBaseModule
                documents={documents}
                user={user}
                isOffline={isOffline}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "safety" && (
              <SafetyModule
                alerts={safetyAlerts}
                rules={safetyRules}
                patients={patients}
                user={user}
                isOffline={isOffline}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "offline" && (
              <OfflineSyncModule
                isOffline={isOffline}
                simulateOffline={simulateOffline}
                onToggleSimulateOffline={() => setSimulateOffline((prev) => !prev)}
                households={households}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "supervisor" && (
              <SupervisorModule
                analytics={analytics}
                user={user}
                onRefresh={refreshAllData}
                onNotify={notify}
              />
            )}

            {activeTab === "evaluation" && (
              <EvaluationModule user={user} onNotify={notify} />
            )}

            {activeTab === "settings" && (
              <SettingsModule
                user={user}
                onUserUpdated={setUser}
                onNotify={notify}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
