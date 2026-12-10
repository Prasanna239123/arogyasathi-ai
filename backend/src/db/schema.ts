import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  real,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type UserRole = "health_worker" | "supervisor" | "admin" | "protocol_reviewer";
export type SupportedLanguage = "en" | "te" | "hi";
export type RiskLevel = "low" | "moderate" | "high" | "critical";
export type SafetySeverity =
  | "informational"
  | "review_required"
  | "urgent_attention"
  | "emergency_concern";
export type ApprovalStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "rejected"
  | "archived";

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

export interface SafetyCondition {
  vitalField?: keyof VisitVitals;
  operator?: "gte" | "lte" | "gt" | "lt" | "eq";
  threshold?: number;
  symptomKeywords?: string[];
  patientCategories?: string[];
  requireAll?: boolean;
}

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

export interface TranslationMetadata {
  originalLanguage: SupportedLanguage;
  translations?: Record<
    string,
    {
      translatedSummary?: string;
      reviewed: boolean;
      reviewedBy?: string | null;
      reviewedAt?: string | null;
    }
  >;
}

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<UserRole>().notNull().default("health_worker"),
    assignedArea: text("assigned_area").notNull().default("Sector 4 - Rural PHC"),
    preferredLanguage: text("preferred_language").$type<SupportedLanguage>().notNull().default("en"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("users_role_idx").on(table.role)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)]
);

export const households = pgTable(
  "households",
  {
    id: serial("id").primaryKey(),
    householdCode: text("household_code").notNull().unique(),
    headName: text("head_name").notNull(),
    village: text("village").notNull(),
    ward: text("ward").notNull().default("Ward 1"),
    address: text("address").notNull(),
    phone: text("phone").notNull().default(""),
    assignedWorkerId: integer("assigned_worker_id").references(() => users.id, {
      onDelete: "set null",
    }),
    riskCategory: text("risk_category").$type<RiskLevel>().notNull().default("low"),
    waterSource: text("water_source").notNull().default("Piped Water"),
    notes: text("notes").notNull().default(""),
    version: integer("version").notNull().default(1),
    clientOperationId: text("client_operation_id").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("households_village_idx").on(table.village),
    index("households_worker_idx").on(table.assignedWorkerId),
  ]
);

export const patients = pgTable(
  "patients",
  {
    id: serial("id").primaryKey(),
    patientCode: text("patient_code").notNull().unique(),
    householdId: integer("household_id").references(() => households.id, {
      onDelete: "set null",
    }),
    fullName: text("full_name").notNull(),
    age: integer("age").notNull(),
    gender: text("gender").notNull().default("female"),
    phone: text("phone").notNull().default(""),
    category: text("category").notNull().default("general"),
    bloodGroup: text("blood_group").notNull().default("Unknown"),
    riskLevel: text("risk_level").$type<RiskLevel>().notNull().default("low"),
    knownConditions: text("known_conditions").notNull().default(""),
    preferredLanguage: text("preferred_language").$type<SupportedLanguage>().notNull().default("en"),
    version: integer("version").notNull().default(1),
    clientOperationId: text("client_operation_id").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("patients_household_idx").on(table.householdId),
    index("patients_risk_idx").on(table.riskLevel),
  ]
);

export const visits = pgTable(
  "visits",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    householdId: integer("household_id").references(() => households.id, {
      onDelete: "set null",
    }),
    workerId: integer("worker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    visitType: text("visit_type").notNull().default("general_checkup"),
    status: text("status").notNull().default("scheduled"),
    scheduledAt: timestamp("scheduled_at").notNull(),
    completedAt: timestamp("completed_at"),
    vitalsJson: jsonb("vitals_json").$type<VisitVitals>().notNull().default({}),
    symptomsText: text("symptoms_text").notNull().default(""),
    notes: text("notes").notNull().default(""),
    version: integer("version").notNull().default(1),
    clientOperationId: text("client_operation_id").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("visits_patient_idx").on(table.patientId),
    index("visits_worker_idx").on(table.workerId),
    index("visits_status_idx").on(table.status),
  ]
);

export const followUps = pgTable(
  "follow_ups",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    visitId: integer("visit_id").references(() => visits.id, { onDelete: "set null" }),
    workerId: integer("worker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    dueDate: timestamp("due_date").notNull(),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("pending"),
    notes: text("notes").notNull().default(""),
    completedAt: timestamp("completed_at"),
    version: integer("version").notNull().default(1),
    clientOperationId: text("client_operation_id").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("followups_patient_idx").on(table.patientId),
    index("followups_status_idx").on(table.status),
  ]
);

export const facilities = pgTable("facilities", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  facilityType: text("facility_type").notNull(),
  district: text("district").notNull(),
  address: text("address").notNull(),
  phone: text("phone").notNull().default("Synthetic Demo Contact"),
  distanceKm: real("distance_km").notNull().default(5.0),
  servicesJson: jsonb("services_json").$type<string[]>().notNull().default([]),
  hasAmbulance: boolean("has_ambulance").notNull().default(false),
  has24x7Emergency: boolean("has_24x7_emergency").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const referrals = pgTable(
  "referrals",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    visitId: integer("visit_id").references(() => visits.id, { onDelete: "set null" }),
    facilityId: integer("facility_id")
      .notNull()
      .references(() => facilities.id, { onDelete: "cascade" }),
    workerId: integer("worker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    urgency: text("urgency").notNull().default("routine"),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("pending"),
    transportArranged: boolean("transport_arranged").notNull().default(false),
    outcomeNotes: text("outcome_notes").notNull().default(""),
    version: integer("version").notNull().default(1),
    clientOperationId: text("client_operation_id").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("referrals_patient_idx").on(table.patientId),
    index("referrals_status_idx").on(table.status),
  ]
);

export const safetyRules = pgTable("safety_rules", {
  id: serial("id").primaryKey(),
  ruleCode: text("rule_code").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  severity: text("severity").$type<SafetySeverity>().notNull(),
  category: text("category").notNull().default("general"),
  conditionJson: jsonb("condition_json").$type<SafetyCondition>().notNull(),
  recommendedActionEn: text("recommended_action_en").notNull(),
  recommendedActionTe: text("recommended_action_te").notNull(),
  recommendedActionHi: text("recommended_action_hi").notNull(),
  isSyntheticDemo: boolean("is_synthetic_demo").notNull().default(true),
  approved: boolean("approved").notNull().default(true),
  version: text("version").notNull().default("1.0-demo"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const safetyAlerts = pgTable(
  "safety_alerts",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id").references(() => patients.id, { onDelete: "set null" }),
    visitId: integer("visit_id").references(() => visits.id, { onDelete: "set null" }),
    ruleId: integer("rule_id").references(() => safetyRules.id, { onDelete: "set null" }),
    ruleCode: text("rule_code").notNull(),
    severity: text("severity").$type<SafetySeverity>().notNull(),
    title: text("title").notNull(),
    details: text("details").notNull(),
    triggerSnapshotJson: jsonb("trigger_snapshot_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: text("status").notNull().default("open"),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewedById: integer("reviewed_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewNotes: text("review_notes").notNull().default(""),
    escalatedTo: text("escalated_to").notNull().default(""),
    clientOperationId: text("client_operation_id").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("alerts_severity_idx").on(table.severity),
    index("alerts_status_idx").on(table.status),
  ]
);

export const safetyAuditLogs = pgTable(
  "safety_audit_logs",
  {
    id: serial("id").primaryKey(),
    alertId: integer("alert_id")
      .notNull()
      .references(() => safetyAlerts.id, { onDelete: "cascade" }),
    actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    details: text("details").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("audit_alert_idx").on(table.alertId)]
);

export const protocolDocuments = pgTable(
  "protocol_documents",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull().default(0),
    contentHash: text("content_hash").notNull(),
    language: text("language").$type<SupportedLanguage>().notNull().default("en"),
    category: text("category").notNull().default("general_protocol"),
    version: text("version").notNull().default("1.0"),
    approvalStatus: text("approval_status").$type<ApprovalStatus>().notNull().default("draft"),
    reviewNotes: text("review_notes").notNull().default(""),
    uploadedById: integer("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewedById: integer("reviewed_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at"),
    pageCount: integer("page_count").notNull().default(1),
    chunkCount: integer("chunk_count").notNull().default(0),
    indexingStatus: text("indexing_status").notNull().default("pending"),
    indexingError: text("indexing_error").notNull().default(""),
    rawText: text("raw_text").notNull().default(""),
    translationMetadataJson: jsonb("translation_metadata_json")
      .$type<TranslationMetadata>()
      .notNull()
      .default({ originalLanguage: "en" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("docs_approval_idx").on(table.approvalStatus),
    uniqueIndex("docs_hash_idx").on(table.contentHash),
  ]
);

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => protocolDocuments.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    pageNumber: integer("page_number").notNull().default(1),
    content: text("content").notNull(),
    language: text("language").$type<SupportedLanguage>().notNull().default("en"),
    tokenCount: integer("token_count").notNull().default(0),
    embeddingModel: text("embedding_model").notNull().default("multilingual-concept-v1"),
    embeddingJson: jsonb("embedding_json").$type<number[]>().notNull(),
    conceptsJson: jsonb("concepts_json").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("chunks_doc_idx").on(table.documentId),
    index("chunks_model_idx").on(table.embeddingModel),
  ]
);

export const aiQueryLogs = pgTable(
  "ai_query_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    queryText: text("query_text").notNull(),
    queryLanguage: text("query_language").$type<SupportedLanguage>().notNull().default("en"),
    responseLanguage: text("response_language").$type<SupportedLanguage>().notNull().default("en"),
    answerText: text("answer_text").notNull(),
    citationsJson: jsonb("citations_json").$type<CitationItem[]>().notNull().default([]),
    abstained: boolean("abstained").notNull().default(false),
    grounded: boolean("grounded").notNull().default(true),
    citationValidityScore: real("citation_validity_score").notNull().default(1.0),
    latencyMs: integer("latency_ms").notNull().default(0),
    providerUsed: text("provider_used").notNull().default("offline-grounded-rag"),
    retrievedChunkCount: integer("retrieved_chunk_count").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("ai_logs_created_idx").on(table.createdAt)]
);

export const syncOperations = pgTable(
  "sync_operations",
  {
    id: serial("id").primaryKey(),
    operationId: text("operation_id").notNull().unique(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id"),
    action: text("action").notNull(),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("completed"),
    conflictDataJson: jsonb("conflict_data_json").$type<Record<string, unknown> | null>(),
    errorMessage: text("error_message").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    processedAt: timestamp("processed_at").notNull().defaultNow(),
  },
  (table) => [index("sync_ops_status_idx").on(table.status)]
);
