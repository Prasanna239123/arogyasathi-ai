// Shared types, copied from backend/src/db/schema.ts. Keep both in sync.
export type ApprovalStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "rejected"
  | "archived";

export interface CitationItem {
  documentId: number;
  title: string;
  filename: string;
  pageNumber: number;
  chunkId: number;
  snippet: string;
  language: SupportedLanguage;
  version: string;
  similarity: number;
}

export type RiskLevel = "low" | "moderate" | "high" | "critical";

export type SafetySeverity =
  | "informational"
  | "review_required"
  | "urgent_attention"
  | "emergency_concern";

export type SupportedLanguage = "en" | "te" | "hi";

export type UserRole = "health_worker" | "supervisor" | "admin" | "protocol_reviewer";

export interface VisitVitals {
  temperatureC?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  pulseBpm?: number | null;
  spo2?: number | null;
  weightKg?: number | null;
  muacCm?: number | null;
  fetalMovementReduced?: boolean | null;
}
