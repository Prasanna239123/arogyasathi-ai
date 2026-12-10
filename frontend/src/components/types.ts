import type {
  UserRole,
  SupportedLanguage,
  RiskLevel,
  SafetySeverity,
  ApprovalStatus,
  VisitVitals,
  CitationItem,
} from "@/types/schema";

export interface AppUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  assignedArea: string;
  preferredLanguage: SupportedLanguage;
  active: boolean;
  createdAt: string;
}

export interface HouseholdRecord {
  id: number;
  householdCode: string;
  headName: string;
  village: string;
  ward: string;
  address: string;
  phone: string;
  assignedWorkerId: number | null;
  riskCategory: RiskLevel;
  waterSource: string;
  notes: string;
  version: number;
  memberCount?: number;
  updatedAt: string;
}

export interface PatientRecord {
  id: number;
  patientCode: string;
  householdId: number | null;
  householdCode?: string | null;
  village?: string | null;
  fullName: string;
  age: number;
  gender: string;
  phone: string;
  category: string;
  bloodGroup: string;
  riskLevel: RiskLevel;
  knownConditions: string;
  preferredLanguage: SupportedLanguage;
  version: number;
  updatedAt: string;
}

export interface VisitRecord {
  id: number;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  patientCategory?: string;
  workerName?: string;
  householdId: number | null;
  workerId: number;
  visitType: string;
  status: string;
  scheduledAt: string;
  completedAt: string | null;
  vitalsJson: VisitVitals;
  symptomsText: string;
  notes: string;
  version: number;
}

export interface FollowUpRecord {
  id: number;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  workerName?: string;
  visitId: number | null;
  title: string;
  dueDate: string;
  priority: string;
  status: string;
  notes: string;
  completedAt: string | null;
  version: number;
}

export interface FacilityRecord {
  id: number;
  name: string;
  facilityType: string;
  district: string;
  address: string;
  phone: string;
  distanceKm: number;
  servicesJson: string[];
  hasAmbulance: boolean;
  has24x7Emergency: boolean;
}

export interface ReferralRecord {
  id: number;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  facilityId: number;
  facilityName?: string;
  facilityType?: string;
  workerName?: string;
  urgency: string;
  reason: string;
  status: string;
  transportArranged: boolean;
  outcomeNotes: string;
  version: number;
  createdAt: string;
}

export interface SafetyRuleRecord {
  id: number;
  ruleCode: string;
  name: string;
  description: string;
  severity: SafetySeverity;
  category: string;
  conditionJson: Record<string, unknown>;
  recommendedActionEn: string;
  recommendedActionTe: string;
  recommendedActionHi: string;
  isSyntheticDemo: boolean;
  approved: boolean;
  version: string;
}

export interface SafetyAuditRecord {
  id: number;
  action: string;
  details: string;
  actorName: string;
  createdAt: string;
}

export interface SafetyAlertRecord {
  id: number;
  patientId: number | null;
  patientName?: string;
  patientCode?: string | null;
  visitId: number | null;
  ruleCode: string;
  severity: SafetySeverity;
  title: string;
  details: string;
  status: string;
  reviewNotes: string;
  escalatedTo: string;
  createdAt: string;
  auditHistory?: SafetyAuditRecord[];
}

export interface ProtocolDocRecord {
  id: number;
  title: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  language: SupportedLanguage;
  category: string;
  version: string;
  approvalStatus: ApprovalStatus;
  reviewNotes: string;
  uploaderName?: string;
  pageCount: number;
  chunkCount: number;
  indexingStatus: string;
  indexingError: string;
  rawText: string;
  updatedAt: string;
}

export interface RagMessage {
  id: string;
  query: string;
  answer: string;
  queryLanguage: SupportedLanguage;
  responseLanguage: SupportedLanguage;
  citations: CitationItem[];
  abstained: boolean;
  grounded: boolean;
  citationValidityScore: number;
  latencyMs: number;
  providerUsed: string;
  disclaimer: string;
  promptInjectionDetected?: boolean;
  timestamp: string;
}

export interface AnalyticsPayload {
  generatedAt: string;
  totals: {
    households: number;
    patients: number;
    highRiskPatients: number;
    visits: number;
    completedVisits: number;
    followUpsPending: number;
    followUpsOverdue: number;
    referralsOpen: number;
    openSafetyAlerts: number;
    approvedProtocols: number;
    indexedChunksTotal: number;
  };
  workerActivity: Array<{
    workerId: number;
    name: string;
    area: string;
    householdsAssigned: number;
    visitsCompleted: number;
    visitsScheduled: number;
    followUpsPending: number;
    referralsInitiated: number;
  }>;
  villageCoverage: Array<{ village: string; households: number; highRisk: number }>;
  visitStatusCounts: Array<{ status: string; count: number }>;
  referralStatusCounts: Array<{ status: string; count: number }>;
  alertSeverityCounts: Array<{ severity: string; count: number }>;
  patientCategoryCounts: Array<{ category: string; count: number }>;
  kbStatusCounts: Array<{ status: string; count: number }>;
  aiMetrics: {
    totalQueries: number;
    groundedRate: number;
    citationValidity: number;
    abstentionCount: number;
    avgLatencyMs: number;
    byLanguage: Array<{ language: string; count: number }>;
  };
  syncMetrics: {
    total: number;
    completed: number;
    conflicts: number;
    failed: number;
  };
}

export type ActiveTab =
  | "dashboard"
  | "patients"
  | "households"
  | "visits"
  | "referrals"
  | "assistant"
  | "knowledge"
  | "safety"
  | "offline"
  | "supervisor"
  | "evaluation"
  | "settings";
