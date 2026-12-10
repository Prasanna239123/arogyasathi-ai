"use client";

import React, { useState } from "react";
import { ShieldCheck, WifiOff, Globe, Mic, Lock, AlertTriangle } from "lucide-react";
import { useI18n } from "@/i18n";
import type { SupportedLanguage } from "@/types/schema";
import type { AppUser } from "./types";
import { BrandMark } from "./BrandMark";

interface LoginViewProps {
  onLoginSuccess: (user: AppUser) => void;
}

const DEMO_ACCOUNTS = [
  {
    email: "asha@arogyasathi.demo",
    roleKey: "auth.roleHealthWorker",
    label: "Lakshmi Devi (ASHA · Telugu)",
    badge: "bg-emerald-100 text-emerald-800",
  },
  {
    email: "supervisor@arogyasathi.demo",
    roleKey: "auth.roleSupervisor",
    label: "Dr. Rajesh Rao (Supervisor)",
    badge: "bg-sky-100 text-sky-800",
  },
  {
    email: "reviewer@arogyasathi.demo",
    roleKey: "auth.roleReviewer",
    label: "Dr. Meena Nair (Reviewer)",
    badge: "bg-amber-100 text-amber-800",
  },
  {
    email: "admin@arogyasathi.demo",
    roleKey: "auth.roleAdmin",
    label: "Kiran Verma (Admin)",
    badge: "bg-purple-100 text-purple-800",
  },
];

export function LoginView({ onLoginSuccess }: LoginViewProps) {
  const { language, setLanguage, t } = useI18n();
  const [email, setEmail] = useState("asha@arogyasathi.demo");
  const [password, setPassword] = useState("DemoPass123!");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submitLogin(targetEmail: string, targetPassword: string) {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = (await res.json()) as { user?: AppUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || t("auth.invalidCredentials"));
        return;
      }
      onLoginSuccess(data.user);
    } catch {
      setError(t("app.errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Persistent Hackathon Demo Notice */}
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-medium text-amber-900 flex items-center justify-center gap-2">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
        <span>{t("app.demoBanner")}</span>
      </div>

      <div className="flex-1 grid lg:grid-cols-2">
        {/* Left Clinical Hero Panel */}
        <div className="bg-[#064E3B] text-white p-8 lg:p-14 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandMark size={44} />
                <div>
                  <h1 className="text-xl font-bold tracking-tight">{t("app.name")}</h1>
                  <p className="text-xs text-emerald-200">Frontline Health-Worker Companion</p>
                </div>
              </div>

              <div className="inline-flex rounded-lg bg-emerald-950/60 p-1 border border-emerald-700/60">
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
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                      language === item.code
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "text-emerald-100 hover:bg-emerald-900/60"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-12 max-w-lg">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800/80 border border-emerald-600/50 px-3 py-1 text-xs font-medium text-emerald-100">
                <WifiOff className="h-3.5 w-3.5 text-emerald-300" />
                Offline-First PWA · Multilingual RAG
              </span>
              <h2 className="mt-5 text-3xl lg:text-4xl font-bold leading-tight tracking-tight">
                {t("app.tagline")}
              </h2>
              <p className="mt-4 text-sm lg:text-base text-emerald-100/90 leading-relaxed">
                {t("auth.subtitle")}
              </p>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 gap-4 max-w-xl">
              <div className="rounded-xl bg-emerald-900/50 border border-emerald-700/50 p-4">
                <Globe className="h-5 w-5 text-emerald-300 mb-2" />
                <div className="text-sm font-semibold">English · తెలుగు · हिन्दी</div>
                <p className="text-xs text-emerald-100/80 mt-1">
                  Cross-language RAG citations from approved protocols with full UI localization.
                </p>
              </div>
              <div className="rounded-xl bg-emerald-900/50 border border-emerald-700/50 p-4">
                <ShieldCheck className="h-5 w-5 text-emerald-300 mb-2" />
                <div className="text-sm font-semibold">Deterministic Safety Engine</div>
                <p className="text-xs text-emerald-100/80 mt-1">
                  Zero-LLM emergency triage rules with supervisor escalation and full audit trails.
                </p>
              </div>
              <div className="rounded-xl bg-emerald-900/50 border border-emerald-700/50 p-4">
                <WifiOff className="h-5 w-5 text-emerald-300 mb-2" />
                <div className="text-sm font-semibold">IndexedDB Offline Sync</div>
                <p className="text-xs text-emerald-100/80 mt-1">
                  Record visits, alerts, and referrals offline with idempotent sync & conflict UI.
                </p>
              </div>
              <div className="rounded-xl bg-emerald-900/50 border border-emerald-700/50 p-4">
                <Mic className="h-5 w-5 text-emerald-300 mb-2" />
                <div className="text-sm font-semibold">Voice Dictation & Speech</div>
                <p className="text-xs text-emerald-100/80 mt-1">
                  Editable speech capture, confirmation workflow, and browser TTS playback.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-10 text-xs text-emerald-200/75">
            Synthetic demo data only. Not clinically validated or intended for real medical diagnosis or prescribing.
          </p>
        </div>

        {/* Right Sign-In Form Panel */}
        <div className="p-6 sm:p-10 lg:p-14 flex items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-2.5 text-emerald-800 mb-2">
              <Lock className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-wider">RBAC Secure Sign-In</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900">{t("auth.title")}</h2>
            <p className="text-sm text-slate-500 mt-1">{t("auth.subtitle")}</p>

            {error && (
              <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <form
              className="mt-6 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                submitLogin(email, password);
              }}
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t("auth.email")}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  placeholder="asha@arogyasathi.demo"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t("auth.password")}
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition cursor-pointer"
              >
                {loading ? t("auth.signingIn") : t("auth.signIn")}
              </button>
            </form>

            <div className="mt-7 pt-5 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-600 mb-3">
                {t("auth.quickDemoAccounts")}
              </p>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("DemoPass123!");
                      submitLogin(acc.email, "DemoPass123!");
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 px-3 py-2 text-left transition cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800">{acc.label}</div>
                      <div className="text-[11px] text-slate-500">{acc.email}</div>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${acc.badge}`}>
                      {t(acc.roleKey)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
