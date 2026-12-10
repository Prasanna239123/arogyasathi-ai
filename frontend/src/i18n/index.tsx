"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { SupportedLanguage } from "@/types/schema";
import en from "./locales/en.json";
import te from "./locales/te.json";
import hi from "./locales/hi.json";

type Dictionary = typeof en;

const LOCALES: Record<SupportedLanguage, Dictionary> = {
  en,
  te,
  hi,
};

const STORAGE_KEY = "arogyasathi_lang";

function getNestedValue(obj: unknown, path: string): string | undefined {
  const keys = path.split(".");
  let current: unknown = obj;
  for (const key of keys) {
    if (current && typeof current === "object" && key in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

export function translateKey(lang: SupportedLanguage, key: string): string {
  return getNestedValue(LOCALES[lang], key) ?? getNestedValue(LOCALES.en, key) ?? key;
}

interface I18nContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  language: "en",
  setLanguage: () => {},
  t: (k) => translateKey("en", k),
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>("en");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === "en" || saved === "te" || saved === "hi") {
          setLanguageState(saved);
          document.documentElement.lang = saved;
        }
      } catch {
        // Ignore storage access errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((nextLang: SupportedLanguage) => {
    setLanguageState(nextLang);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLang);
      document.documentElement.lang = nextLang;
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const t = useCallback((key: string) => translateKey(language, key), [language]);

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
