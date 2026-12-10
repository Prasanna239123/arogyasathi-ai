import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  users,
  households,
  patients,
  visits,
  followUps,
  referrals,
  safetyAlerts,
  protocolDocuments,
  aiQueryLogs,
  syncOperations,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const [
    allUsers,
    allHouseholds,
    allPatients,
    allVisits,
    allFollowUps,
    allReferrals,
    allAlerts,
    allDocs,
    allAiLogs,
    allSyncOps,
  ] = await Promise.all([
    db.select().from(users),
    db.select().from(households),
    db.select().from(patients),
    db.select().from(visits),
    db.select().from(followUps),
    db.select().from(referrals),
    db.select().from(safetyAlerts),
    db.select().from(protocolDocuments),
    db.select().from(aiQueryLogs),
    db.select().from(syncOperations),
  ]);

  // Worker Activity breakdown from real DB records
  const workerActivity = allUsers
    .filter((u) => u.role === "health_worker")
    .map((w) => ({
      workerId: w.id,
      name: w.name,
      area: w.assignedArea,
      householdsAssigned: allHouseholds.filter((h) => h.assignedWorkerId === w.id).length,
      visitsCompleted: allVisits.filter((v) => v.workerId === w.id && v.status === "completed").length,
      visitsScheduled: allVisits.filter((v) => v.workerId === w.id && v.status === "scheduled").length,
      followUpsPending: allFollowUps.filter((f) => f.workerId === w.id && f.status === "pending").length,
      referralsInitiated: allReferrals.filter((r) => r.workerId === w.id).length,
    }));

  // Village coverage
  const villageMap = new Map<string, { village: string; households: number; highRisk: number }>();
  for (const h of allHouseholds) {
    const entry = villageMap.get(h.village) || { village: h.village, households: 0, highRisk: 0 };
    entry.households += 1;
    if (h.riskCategory === "high" || h.riskCategory === "critical") entry.highRisk += 1;
    villageMap.set(h.village, entry);
  }

  // Status counts
  const visitStatusCounts = ["scheduled", "in_progress", "completed", "missed"].map((status) => ({
    status,
    count: allVisits.filter((v) => v.status === status).length,
  }));

  const referralStatusCounts = ["pending", "accepted", "in_transit", "completed", "cancelled"].map(
    (status) => ({
      status,
      count: allReferrals.filter((r) => r.status === status).length,
    })
  );

  const alertSeverityCounts = [
    "emergency_concern",
    "urgent_attention",
    "review_required",
    "informational",
  ].map((severity) => ({
    severity,
    count: allAlerts.filter((a) => a.severity === severity).length,
  }));

  const patientCategoryCounts = ["maternal", "pediatric", "chronic", "elderly", "general"].map(
    (category) => ({
      category,
      count: allPatients.filter((p) => p.category === category).length,
    })
  );

  const kbStatusCounts = ["approved", "pending_review", "draft", "rejected", "archived"].map(
    (status) => ({
      status,
      count: allDocs.filter((d) => d.approvalStatus === status).length,
    })
  );

  const aiTotal = allAiLogs.length;
  const aiMetrics = {
    totalQueries: aiTotal,
    groundedRate:
      aiTotal > 0 ? Number((allAiLogs.filter((l) => l.grounded).length / aiTotal).toFixed(4)) : 1,
    citationValidity:
      aiTotal > 0
        ? Number((allAiLogs.reduce((s, l) => s + l.citationValidityScore, 0) / aiTotal).toFixed(4))
        : 1,
    abstentionCount: allAiLogs.filter((l) => l.abstained).length,
    avgLatencyMs:
      aiTotal > 0 ? Math.round(allAiLogs.reduce((s, l) => s + l.latencyMs, 0) / aiTotal) : 0,
    byLanguage: ["en", "te", "hi"].map((lang) => ({
      language: lang,
      count: allAiLogs.filter((l) => l.queryLanguage === lang).length,
    })),
  };

  const syncMetrics = {
    total: allSyncOps.length,
    completed: allSyncOps.filter((s) => s.status === "completed").length,
    conflicts: allSyncOps.filter((s) => s.status === "conflict").length,
    failed: allSyncOps.filter((s) => s.status === "failed").length,
  };

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    totals: {
      households: allHouseholds.length,
      patients: allPatients.length,
      highRiskPatients: allPatients.filter((p) => p.riskLevel === "high" || p.riskLevel === "critical")
        .length,
      visits: allVisits.length,
      completedVisits: allVisits.filter((v) => v.status === "completed").length,
      followUpsPending: allFollowUps.filter((f) => f.status === "pending" || f.status === "overdue")
        .length,
      followUpsOverdue: allFollowUps.filter((f) => f.status === "overdue").length,
      referralsOpen: allReferrals.filter((r) => r.status !== "completed" && r.status !== "cancelled")
        .length,
      openSafetyAlerts: allAlerts.filter((a) => a.status === "open" || a.status === "escalated")
        .length,
      approvedProtocols: allDocs.filter((d) => d.approvalStatus === "approved").length,
      indexedChunksTotal: allDocs.reduce((sum, d) => sum + (d.chunkCount || 0), 0),
    },
    workerActivity,
    villageCoverage: Array.from(villageMap.values()),
    visitStatusCounts,
    referralStatusCounts,
    alertSeverityCounts,
    patientCategoryCounts,
    kbStatusCounts,
    aiMetrics,
    syncMetrics,
  });
}
