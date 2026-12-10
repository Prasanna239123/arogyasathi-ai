import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  households,
  patients,
  visits,
  followUps,
  referrals,
  facilities,
  safetyAlerts,
  safetyRules,
  protocolDocuments,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const [
    allHouseholds,
    allPatients,
    allVisits,
    allFollowUps,
    allReferrals,
    allFacilities,
    allAlerts,
    allRules,
    approvedDocs,
  ] = await Promise.all([
    db.select().from(households).orderBy(desc(households.updatedAt)),
    db.select().from(patients).orderBy(desc(patients.updatedAt)),
    db.select().from(visits).orderBy(desc(visits.scheduledAt)),
    db.select().from(followUps).orderBy(desc(followUps.dueDate)),
    db.select().from(referrals).orderBy(desc(referrals.createdAt)),
    db.select().from(facilities),
    db.select().from(safetyAlerts).orderBy(desc(safetyAlerts.createdAt)),
    db.select().from(safetyRules).where(eq(safetyRules.approved, true)),
    db
      .select({
        id: protocolDocuments.id,
        title: protocolDocuments.title,
        filename: protocolDocuments.filename,
        language: protocolDocuments.language,
        version: protocolDocuments.version,
        pageCount: protocolDocuments.pageCount,
        rawText: protocolDocuments.rawText,
      })
      .from(protocolDocuments)
      .where(eq(protocolDocuments.approvalStatus, "approved")),
  ]);

  return NextResponse.json({
    syncedAt: new Date().toISOString(),
    storageNotice:
      "Local browser offline cache uses IndexedDB without client-side encryption. Restrict device access appropriately.",
    data: {
      households: allHouseholds,
      patients: allPatients,
      visits: allVisits,
      followUps: allFollowUps,
      referrals: allReferrals,
      facilities: allFacilities,
      safetyAlerts: allAlerts,
      safetyRules: allRules,
      approvedProtocols: approvedDocs,
    },
  });
}
