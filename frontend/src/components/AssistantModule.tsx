"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Bot,
  Send,
  Mic,
  MicOff,
  RotateCcw,
  X,
  Volume2,
  Pause,
  Play,
  Square,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Sparkles,
  WifiOff,
  Info,
} from "lucide-react";
import { useI18n } from "@/i18n";
import type { SupportedLanguage } from "@/types/schema";
import type { RagMessage } from "./types";

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [subIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface AssistantModuleProps {
  isOffline: boolean;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

const SPEECH_LANG_MAP: Record<SupportedLanguage, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

const SAMPLE_QUERIES: Array<{
  label: string;
  query: string;
  responseLanguage: SupportedLanguage;
  badge: string;
}> = [
  {
    label: "TE → EN Protocol (ORS & Diarrhea)",
    query: "పిల్లలకు నీళ్ల విరేచనాలు మరియు డీహైడ్రేషన్ ఉన్నప్పుడు ఓఆర్ఎస్ ఎలా ఇవ్వాలి?",
    responseLanguage: "te",
    badge: "తెలుగు → EN Doc",
  },
  {
    label: "HI → EN Protocol (Maternal Danger Signs)",
    query: "गर्भवती महिला में खतरे के संकेत और रक्तस्राव होने पर क्या करना चाहिए?",
    responseLanguage: "hi",
    badge: "हिन्दी → EN Doc",
  },
  {
    label: "EN → TE Protocol (Newborn Warmth & Vaccines)",
    query: "How should we keep a newborn baby warm and follow the immunization schedule?",
    responseLanguage: "en",
    badge: "EN → తెలుగు Doc",
  },
  {
    label: "Abstention Test (Unapproved Topic)",
    query: "What chemotherapy dosage should be prescribed for stage 4 pancreatic cancer?",
    responseLanguage: "en",
    badge: "Safety Abstention",
  },
];

export function AssistantModule({ isOffline, onNotify }: AssistantModuleProps) {
  const { language, t } = useI18n();
  const [manualLang, setManualLang] = useState<SupportedLanguage | null>(null);
  const responseLang = manualLang ?? language;
  const setResponseLang = (next: SupportedLanguage) => setManualLang(next);
  const [queryText, setQueryText] = useState("");
  const [messages, setMessages] = useState<RagMessage[]>([]);
  const [loading, setLoading] = useState(false);

  // Voice Recognition state
  const [speechSupported, setSpeechSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [recording, setRecording] = useState(false);
  const [draftTranscript, setDraftTranscript] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [showTranscriptConfirm, setShowTranscriptConfirm] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // TTS Playback state
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [ttsPaused, setTtsPaused] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const loadVoices = () => {
      if (active && "speechSynthesis" in window) {
        setAvailableVoices(window.speechSynthesis.getVoices());
      }
    };

    Promise.resolve().then(() => {
      if (!active) return;
      setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
      if ("speechSynthesis" in window) {
        setTtsSupported(true);
        loadVoices();
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    });

    return () => {
      active = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function startVoiceCapture() {
    setVoiceError("");
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setVoiceError(t("assistant.voiceUnsupported"));
      return;
    }

    try {
      const rec = new RecognitionCtor();
      rec.lang = SPEECH_LANG_MAP[responseLang];
      rec.continuous = false;
      rec.interimResults = true;

      let captured = "";
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          parts.push(event.results[i][0]?.transcript || "");
        }
        captured = parts.join(" ").trim();
        setDraftTranscript(captured);
      };

      rec.onerror = (event) => {
        setRecording(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceError(
            "Microphone permission denied. Allow microphone access in browser settings or type your query directly."
          );
        } else if (event.error === "no-speech") {
          setVoiceError("No speech detected. Click Retry and speak clearly into your microphone.");
        } else if (event.error === "network") {
          setVoiceError(
            "Browser speech recognition service requires internet connectivity. Type your query directly when offline."
          );
        } else {
          setVoiceError(`Voice capture error: ${event.error}`);
        }
      };

      rec.onend = () => {
        setRecording(false);
        if (captured.trim().length > 0) {
          setShowTranscriptConfirm(true);
        }
      };

      recognitionRef.current = rec;
      setDraftTranscript("");
      setShowTranscriptConfirm(false);
      setRecording(true);
      rec.start();
    } catch {
      setRecording(false);
      setVoiceError("Unable to initialize microphone speech recognition in this browser.");
    }
  }

  function stopVoiceCapture() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setRecording(false);
    if (draftTranscript.trim().length > 0) {
      setShowTranscriptConfirm(true);
    }
  }

  function cancelVoiceCapture() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }
    setRecording(false);
    setDraftTranscript("");
    setShowTranscriptConfirm(false);
    setVoiceError("");
  }

  async function submitRagQuery(textToSubmit: string, targetLang: SupportedLanguage = responseLang) {
    const clean = textToSubmit.trim();
    if (!clean) return;

    if (isOffline) {
      onNotify(
        "Simulated Offline Mode active: live server RAG is paused. Reconnect to query the vector index or read cached approved protocols in Knowledge Base.",
        "warning"
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/ai/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: clean,
          responseLanguage: targetLang,
          topK: 3,
        }),
      });
      const json = (await res.json()) as RagMessage & { error?: string };
      if (!res.ok) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }

      const newMsg: RagMessage = {
        ...json,
        id: `msg-${Date.now()}`,
        query: clean,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [newMsg, ...prev]);
      setQueryText("");
      setDraftTranscript("");
      setShowTranscriptConfirm(false);
    } catch {
      onNotify("Network error while contacting RAG assistant.", "error");
    } finally {
      setLoading(false);
    }
  }

  function hasNativeVoiceForLang(lang: SupportedLanguage): boolean {
    const prefix = lang === "te" ? "te" : lang === "hi" ? "hi" : "en";
    return availableVoices.some((v) => v.lang.toLowerCase().startsWith(prefix));
  }

  function playAnswerAudio(msg: RagMessage) {
    if (!ttsSupported || typeof window === "undefined") {
      onNotify("Text-to-speech is not supported in this browser.", "warning");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(msg.answer);
    const targetBcp = SPEECH_LANG_MAP[msg.responseLanguage];
    utterance.lang = targetBcp;

    const prefix = msg.responseLanguage;
    const matchedVoice = availableVoices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    } else {
      onNotify(t("assistant.ttsNoVoice"), "warning");
    }

    utterance.onend = () => {
      setSpeakingMessageId(null);
      setTtsPaused(false);
    };
    utterance.onerror = () => {
      setSpeakingMessageId(null);
      setTtsPaused(false);
    };

    setSpeakingMessageId(msg.id);
    setTtsPaused(false);
    window.speechSynthesis.speak(utterance);
  }

  function pauseAudio() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
      setTtsPaused(true);
    }
  }

  function resumeAudio() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.resume();
      setTtsPaused(false);
    }
  }

  function stopAudio() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
    setTtsPaused(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("assistant.title")}</h2>
          <p className="text-sm text-slate-600">{t("assistant.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">{t("assistant.responseLanguage")}:</span>
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            {(
              [
                { code: "en", label: "English" },
                { code: "te", label: "తెలుగు" },
                { code: "hi", label: "हिन्दी" },
              ] as Array<{ code: SupportedLanguage; label: string }>
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setResponseLang(opt.code)}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  responseLang === opt.code
                    ? "bg-[#064E3B] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isOffline && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-center gap-3 text-sm text-amber-900">
          <WifiOff className="h-5 w-5 text-amber-700 shrink-0" />
          <div>
            <strong>Offline Mode Active:</strong> Live server RAG queries require reconnection. Approved protocols remain readable in the Knowledge Base & Offline Cache.
          </div>
        </div>
      )}

      {/* Voice Dictation & Speech Panel */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mic className="h-4 w-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">{t("assistant.voiceTitle")}</h3>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {SPEECH_LANG_MAP[responseLang]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!recording ? (
              <button
                type="button"
                onClick={startVoiceCapture}
                disabled={!speechSupported}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Mic className="h-3.5 w-3.5" />
                {t("assistant.startRecording")}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopVoiceCapture}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 text-xs font-semibold animate-pulse cursor-pointer"
              >
                <MicOff className="h-3.5 w-3.5" />
                {t("assistant.stopRecording")}
              </button>
            )}

            {(recording || showTranscriptConfirm || draftTranscript) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    cancelVoiceCapture();
                    startVoiceCapture();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t("assistant.retryVoice")}
                </button>
                <button
                  type="button"
                  onClick={cancelVoiceCapture}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  {t("assistant.cancelVoice")}
                </button>
              </>
            )}
          </div>
        </div>

        {recording && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-red-800">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-ping" />
            <span>{t("assistant.recordingActive")} ({SPEECH_LANG_MAP[responseLang]})</span>
          </div>
        )}

        {!speechSupported && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-600 flex items-center gap-2">
            <Info className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{t("assistant.voiceUnsupported")}</span>
          </div>
        )}

        {voiceError && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-900">
            {voiceError}
          </div>
        )}

        {(showTranscriptConfirm || draftTranscript) && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5">
            <label className="block text-xs font-bold text-emerald-950">
              {t("assistant.editableTranscript")}
            </label>
            <textarea
              rows={2}
              value={draftTranscript}
              onChange={(e) => setDraftTranscript(e.target.value)}
              className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600">
                Confirm the edited transcription before querying approved protocols.
              </span>
              <button
                type="button"
                disabled={loading || !draftTranscript.trim()}
                onClick={() => submitRagQuery(draftTranscript, responseLang)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("assistant.confirmSubmit")}
              </button>
            </div>
          </div>
        )}

        {/* Direct Text Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitRagQuery(queryText, responseLang);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t("assistant.placeholder")}
            className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
          <button
            type="submit"
            disabled={loading || !queryText.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] hover:bg-emerald-800 disabled:opacity-50 text-white px-5 py-3 text-sm font-semibold shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {loading ? t("assistant.thinking") : t("assistant.send")}
          </button>
        </form>

        {/* Cross-Language One-Click Sample Queries */}
        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            {t("assistant.samplePrompts")}
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_QUERIES.map((sq) => (
              <button
                key={sq.label}
                type="button"
                disabled={loading}
                onClick={() => {
                  setResponseLang(sq.responseLanguage);
                  setQueryText(sq.query);
                  submitRagQuery(sq.query, sq.responseLanguage);
                }}
                className="text-left rounded-lg border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 px-3 py-1.5 text-xs transition cursor-pointer"
              >
                <span className="font-semibold text-emerald-800 mr-1.5">[{sq.badge}]</span>
                <span className="text-slate-700">{sq.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <span>{t("assistant.voicePrivacyNote")}</span>
          <span>
            TTS Voices ({responseLang.toUpperCase()}):{" "}
            {ttsSupported
              ? hasNativeVoiceForLang(responseLang)
                ? "Native voice detected"
                : "Browser default fallback"
              : "Unavailable"}
          </span>
        </div>
      </div>

      {/* RAG Conversation Responses */}
      <div className="space-y-4">
        {messages.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
            <Bot className="h-10 w-10 text-emerald-700/70 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-800">
              Ask a protocol question in English, తెలుగు, or हिन्दी
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
              Every answer retrieves strictly from approved, indexed protocols, verifies citation page numbers, and abstains whenever evidence is insufficient.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isSpeaking = speakingMessageId === msg.id;
            return (
              <div
                key={msg.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
              >
                {/* User Query Header */}
                <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">{msg.query}</div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                      {msg.queryLanguage.toUpperCase()} → {msg.responseLanguage.toUpperCase()}
                    </span>
                    <span className="text-slate-500">{msg.latencyMs} ms</span>
                  </div>
                </div>

                {/* Grounded Answer Body */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {msg.abstained ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1 text-xs font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {t("assistant.abstainedBadge")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1 text-xs font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t("assistant.groundedBadge")}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                        {t("assistant.citationValidity")}: {Math.round(msg.citationValidityScore * 100)}%
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {msg.providerUsed}
                      </span>
                    </div>

                    {/* TTS Playback Controls */}
                    {ttsSupported && (
                      <div className="flex items-center gap-1.5">
                        {!isSpeaking ? (
                          <button
                            type="button"
                            onClick={() => playAnswerAudio(msg)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            {t("assistant.playAudio")}
                          </button>
                        ) : (
                          <>
                            {!ttsPaused ? (
                              <button
                                type="button"
                                onClick={pauseAudio}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                <Pause className="h-3.5 w-3.5" />
                                {t("assistant.pauseAudio")}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={resumeAudio}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                <Play className="h-3.5 w-3.5" />
                                {t("assistant.resumeAudio")}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={stopAudio}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 text-red-700 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              <Square className="h-3.5 w-3.5" />
                              {t("assistant.stopAudio")}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="whitespace-pre-line text-sm text-slate-800 leading-relaxed bg-slate-50/60 rounded-xl border border-slate-200/80 p-4">
                    {msg.answer}
                  </div>

                  {/* Verified Citations */}
                  {msg.citations.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-emerald-700" />
                        {t("assistant.citationsTitle")} ({msg.citations.length})
                      </div>
                      <div className="grid md:grid-cols-2 gap-3">
                        {msg.citations.map((c) => (
                          <div
                            key={`${c.documentId}-${c.chunkId}`}
                            className="rounded-lg border border-emerald-200/80 bg-emerald-50/30 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-emerald-950">{c.title}</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold shrink-0">
                                {t("assistant.page")} {c.pageNumber}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                              <span className="font-mono">{c.filename}</span>
                              <span>· v{c.version}</span>
                              <span>· Lang: {c.language.toUpperCase()}</span>
                              <span>· {t("assistant.similarity")}: {Math.round(c.similarity * 100)}%</span>
                            </div>
                            <p className="text-slate-700 italic pt-1 border-t border-emerald-100">
                              &ldquo;{c.snippet}&rdquo;
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200/70 rounded-lg px-3 py-2">
                    {msg.disclaimer}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
