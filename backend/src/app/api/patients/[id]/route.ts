import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { patients, visits, followUps, referrals, safetyAlerts } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid patient ID." }, { status: 400 });
  }

  const rows = await db.select().from(patients).where(eq(patients.id, numericId)).limit(1);
  if (rows.length === 0) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }

  const [patientVisits, patientFollowUps, patientReferrals, patientAlerts] = await Promise.all([
    db.select().from(visits).where(eq(visits.patientId, numericId)).orderBy(desc(visits.scheduledAt)),
    db.select().from(followUps).where(eq(followUps.patientId, numericId)).orderBy(desc(followUps.dueDate)),
    db.select().from(referrals).where(eq(referrals.patientId, numericId)).orderBy(desc(referrals.createdAt)),
    db.select().from(safetyAlerts).where(eq(safetyAlerts.patientId, numericId)).orderBy(desc(safetyAlerts.createdAt)),
  ]);

  return NextResponse.json({
    patient: rows[0],
    visits: patientVisits,
    followUps: patientFollowUps,
    referrals: patientReferrals,
    alerts: patientAlerts,
  });
}

const patchPatientSchema = z.object({
  householdId: z.number().int().positive().nullable().optional(),
  fullName: z.string().min(2).max(120).optional(),
  age: z.number().int().min(0).max(120).optional(),
  gender: z.enum(["female", "male", "other"]).optional(),
  phone: z.string().max(40).optional(),
  category: z.enum(["maternal", "pediatric", "general", "chronic", "elderly"]).optional(),
  bloodGroup: z.string().max(15).optional(),
  riskLevel: z.enum(["low", "moderate", "high", "critical"]).optional(),
  knownConditions: z.string().max(500).optional(),
  preferredLanguage: z.enum(["en", "te", "hi"]).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid patient ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchPatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid patient update payload." }, { status: 400 });
    }

    const existing = await db.select().from(patients).where(eq(patients.id, numericId)).limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }

    const { expectedVersion, ...updates } = parsed.data;
    if (expectedVersion !== undefined && existing[0].version !== expectedVersion) {
      return NextResponse.json(
        {
          error: "Version conflict detected.",
          conflict: true,
          serverRecord: existing[0],
        },
        { status: 409 }
      );
    }

    const [updated] = await db
      .update(patients)
      .set({
        ...updates,
        version: existing[0].version + 1,
        updatedAt: new Date(),
      })
      .where(eq(patients.id, numericId))
      .returning();

    return NextResponse.json({ patient: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update patient." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, ["admin", "supervisor", "health_worker"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid patient ID." }, { status: 400 });
  }

  const deleted = await db.delete(patients).where(eq(patients.id, numericId)).returning();
  if (deleted.length === 0) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: numericId });
}
