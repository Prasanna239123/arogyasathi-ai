"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Upload,
  CheckCircle2,
  XCircle,
  Archive,
  RefreshCw,
  Eye,
  X,
  FileText,
  Lock,
} from "lucide-react";
import { useI18n } from "@/i18n";
import type { AppUser, ProtocolDocRecord } from "./types";
import type { SupportedLanguage } from "@/types/schema";

interface KnowledgeBaseModuleProps {
  documents: ProtocolDocRecord[];
  user: AppUser;
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "warning" | "error") => void;
}

interface ChunkPreview {
  id: number;
  chunkIndex: number;
  pageNumber: number;
  content: string;
  language: string;
  embeddingModel: string;
  conceptsJson: string[];
}

export function KnowledgeBaseModule({
  documents,
  user,
  isOffline,
  onRefresh,
  onNotify,
}: KnowledgeBaseModuleProps) {
  const { t } = useI18n();
  const canReview = user.role === "protocol_reviewer" || user.role === "admin";
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadForm, setUploadForm] = useState({
    title: "",
    language: "en" as SupportedLanguage,
    category: "maternal_health",
    version: "1.0-demo",
    content: "",
    approvalStatus: "pending_review",
  });

  const [inspectDoc, setInspectDoc] = useState<{
    doc: ProtocolDocRecord;
    chunks: ChunkPreview[];
  } | null>(null);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (isOffline) {
      onNotify("Document upload and indexing requires online server access.", "warning");
      return;
    }

    setUploading(true);
    try {
      let res: Response;
      if (selectedFile) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("title", uploadForm.title || selectedFile.name);
        fd.append("language", uploadForm.language);
        fd.append("category", uploadForm.category);
        fd.append("version", uploadForm.version);
        fd.append("approvalStatus", canReview ? uploadForm.approvalStatus : "pending_review");
        res = await fetch("/api/documents", { method: "POST", body: fd });
      } else {
        if (!uploadForm.content.trim()) {
          onNotify("Select a PDF/TXT/MD file or paste protocol text.", "warning");
          return;
        }
        res = await fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...uploadForm,
            approvalStatus: canReview ? uploadForm.approvalStatus : "pending_review",
          }),
        });
      }

      const json = (await res.json()) as { error?: string; indexing?: { status: string; chunkCount: number } };
      if (!res.ok) {
        onNotify(json.error || t("app.errorGeneric"), "error");
        return;
      }

      setUploadOpen(false);
      setSelectedFile(null);
      setUploadForm({
        title: "",
        language: "en",
        category: "maternal_health",
        version: "1.0-demo",
        content: "",
        approvalStatus: "pending_review",
      });
      onNotify(
        `Protocol uploaded. Indexing status: ${json.indexing?.status} (${json.indexing?.chunkCount ?? 0} chunks).`,
        "success"
      );
      await onRefresh();
    } finally {
      setUploading(false);
    }
  }

  async function updateApproval(docId: number, status: string) {
    const res = await fetch(`/api/documents/${docId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        approvalStatus: status,
        reviewNotes: `Status updated to ${status} by ${user.name}`,
      }),
    });
    const json = (await res.json()) as { error?: string; indexing?: { status: string; chunkCount: number } };
    if (!res.ok) {
      onNotify(json.error || t("app.errorGeneric"), "error");
      return;
    }
    onNotify(
      `Document marked ${status}. Vector index: ${json.indexing?.status} (${json.indexing?.chunkCount ?? 0} chunks).`,
      "success"
    );
    await onRefresh();
  }

  async function reindexDoc(docId: number) {
    const res = await fetch(`/api/documents/${docId}/reindex`, { method: "POST" });
    const json = (await res.json()) as { error?: string; chunkCount?: number; status?: string };
    if (!res.ok) {
      onNotify(json.error || "Re-indexing failed.", "error");
      return;
    }
    onNotify(`Re-indexed cleanly: ${json.chunkCount ?? 0} chunks (${json.status}).`, "success");
    await onRefresh();
  }

  async function openInspect(doc: ProtocolDocRecord) {
    const res = await fetch(`/api/documents/${doc.id}`);
    if (!res.ok) return;
    const json = (await res.json()) as { document: ProtocolDocRecord; chunks: ChunkPreview[] };
    setInspectDoc({ doc: json.document, chunks: json.chunks });
  }

  const approvalBadge = (st: string) => {
    switch (st) {
      case "approved":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "pending_review":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "rejected":
        return "bg-red-100 text-red-800 border-red-200";
      case "archived":
        return "bg-slate-200 text-slate-700 border-slate-300";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("knowledge.title")}</h2>
          <p className="text-sm text-slate-600">{t("knowledge.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] hover:bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          {t("knowledge.uploadProtocol")}
        </button>
      </div>

      <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-xs text-sky-950 flex flex-wrap items-center justify-between gap-2">
        <span>{t("knowledge.translationNotice")}</span>
        {!canReview && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-full">
            <Lock className="h-3 w-3" /> {t("knowledge.reviewerOnly")}
          </span>
        )}
      </div>

      <div className="space-y-3">
        {documents.map((doc) => (
          <div
            key={doc.id}
            className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <BookOpen className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-bold text-slate-900 text-sm">{doc.title}</span>
                <span
                  className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${approvalBadge(doc.approvalStatus)}`}
                >
                  {doc.approvalStatus.replace("_", " ")}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {doc.language.toUpperCase()}
                </span>
              </div>
              <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                <span className="font-mono">{doc.filename}</span>
                <span>v{doc.version}</span>
                <span>
                  {doc.pageCount} {t("knowledge.pages")} · {doc.chunkCount} {t("knowledge.chunks")}
                </span>
                <span>
                  Index:{" "}
                  <strong
                    className={
                      doc.indexingStatus === "indexed"
                        ? "text-emerald-700"
                        : doc.indexingStatus === "failed"
                          ? "text-red-700"
                          : "text-amber-700"
                    }
                  >
                    {doc.indexingStatus}
                  </strong>
                </span>
              </div>
              {doc.reviewNotes && <p className="text-xs text-slate-600">{doc.reviewNotes}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => openInspect(doc)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                {t("knowledge.viewChunks")}
              </button>

              {canReview && (
                <>
                  {doc.approvalStatus !== "approved" && (
                    <button
                      type="button"
                      onClick={() => updateApproval(doc.id, "approved")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t("knowledge.approve")}
                    </button>
                  )}
                  {doc.approvalStatus === "approved" && (
                    <button
                      type="button"
                      onClick={() => reindexDoc(doc.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {t("knowledge.reindex")}
                    </button>
                  )}
                  {doc.approvalStatus !== "rejected" && (
                    <button
                      type="button"
                      onClick={() => updateApproval(doc.id, "rejected")}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {t("knowledge.reject")}
                    </button>
                  )}
                  {doc.approvalStatus !== "archived" && (
                    <button
                      type="button"
                      onClick={() => updateApproval(doc.id, "archived")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      {t("knowledge.archive")}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">{t("knowledge.uploadProtocol")}</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleUpload} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("knowledge.docTitle")} *
                </label>
                <input
                  required={!selectedFile}
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  placeholder="e.g. Community Fever Triage Protocol (Synthetic Demo)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("knowledge.language")}
                  </label>
                  <select
                    value={uploadForm.language}
                    onChange={(e) =>
                      setUploadForm({ ...uploadForm, language: e.target.value as SupportedLanguage })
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
                    {t("knowledge.version")}
                  </label>
                  <input
                    value={uploadForm.version}
                    onChange={(e) => setUploadForm({ ...uploadForm, version: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("knowledge.approvalStatus")}
                  </label>
                  <select
                    value={canReview ? uploadForm.approvalStatus : "pending_review"}
                    disabled={!canReview}
                    onChange={(e) => setUploadForm({ ...uploadForm, approvalStatus: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                  >
                    <option value="pending_review">Pending Review</option>
                    <option value="draft">Draft</option>
                    {canReview && <option value="approved">Approved (Auto-Index)</option>}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("knowledge.fileLabel")}
                </label>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-dashed border-slate-300 p-3 text-xs bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("knowledge.orPasteText")}
                </label>
                <textarea
                  rows={5}
                  value={uploadForm.content}
                  onChange={(e) => setUploadForm({ ...uploadForm, content: e.target.value })}
                  placeholder="Paste protocol content here. Use ---PAGE--- on a separate line to separate pages."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  {t("app.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-[#064E3B] text-white px-5 py-2 text-sm font-semibold cursor-pointer"
                >
                  {uploading ? "Processing..." : t("knowledge.uploadProtocol")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Chunks Modal */}
      {inspectDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{inspectDoc.doc.title}</h3>
                <p className="text-xs text-slate-500">
                  {inspectDoc.doc.filename} · Status: {inspectDoc.doc.approvalStatus} · Indexed Chunks:{" "}
                  {inspectDoc.chunks.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            {inspectDoc.chunks.length === 0 ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                This document is currently NOT indexed into active RAG retrieval because its status is{" "}
                <strong>{inspectDoc.doc.approvalStatus}</strong>. Only approved documents enter the trusted vector index.
              </div>
            ) : (
              <div className="space-y-3">
                {inspectDoc.chunks.map((ch) => (
                  <div key={ch.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" />
                        Chunk #{ch.chunkIndex + 1} · Page {ch.pageNumber}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{ch.embeddingModel}</span>
                    </div>
                    <p className="text-slate-700 whitespace-pre-line">{ch.content}</p>
                    {ch.conceptsJson && ch.conceptsJson.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {ch.conceptsJson.map((c) => (
                          <span
                            key={c}
                            className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px]"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
