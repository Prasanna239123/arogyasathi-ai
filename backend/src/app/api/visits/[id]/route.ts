import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { visits, patients } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { evaluateSafetyRules, persistTriggeredAlerts } from "@/lib/safety/engine";

const patchVisitSchema = z.object({
  status: z.enum(["scheduled", "in_progress", "completed", "missed"]).optional(),
  visitType: z
    .enum(["antenatal", "postnatal", "immunization", "general_checkup", "follow_up", "emergency_triage"])
    .optional(),
  scheduledAt: z.string().optional(),
  vitalsJson: z
    .object({
      temperatureC: z.number().min(30).max(45).nullable().optional(),
      systolicBp: z.number().min(50).max(260).nullable().optional(),
      diastolicBp: z.number().min(30).max(160).nullable().optional(),
      pulseBpm: z.number().min(30).max(220).nullable().optional(),
      spo2: z.number().min(50).max(100).nullable().optional(),
      weightKg: z.number().min(0.5).max(250).nullable().optional(),
      muacCm: z.number().min(5).max(50).nullable().optional(),
      fetalMovementReduced: z.boolean().nullable().optional(),
    })
    .optional(),
  symptomsText: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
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
    return NextResponse.json({ error: "Invalid visit ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchVisitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid visit update payload." }, { status: 400 });
    }

    const existing = await db.select().from(visits).where(eq(visits.id, numericId)).limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Visit not found." }, { status: 404 });
    }

    const { expectedVersion, scheduledAt, ...rest } = parsed.data;
    if (expectedVersion !== undefined && existing[0].version !== expectedVersion) {
      return NextResponse.json(
        { error: "Version conflict detected.", conflict: true, serverRecord: existing[0] },
        { status: 409 }
      );
    }

    const updateFields: Record<string, unknown> = {
      ...rest,
      version: existing[0].version + 1,
      updatedAt: new Date(),
    };
    if (scheduledAt) {
      const parsedDate = new Date(scheduledAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        updateFields.scheduledAt = parsedDate;
      }
    }
    if (rest.status === "completed" && !existing[0].completedAt) {
      updateFields.completedAt = new Date();
    }

    const [updated] = await db
      .update(visits)
      .set(updateFields)
      .where(eq(visits.id, numericId))
      .returning();

    let persistedAlerts: unknown[] = [];
    if (rest.vitalsJson || rest.symptomsText) {
      const [patient] = await db
        .select()
        .from(patients)
        .where(eq(patients.id, updated.patientId))
        .limit(1);
      const triggered = await evaluateSafetyRules({
        vitals: updated.vitalsJson,
        symptomsText: `${updated.symptomsText} ${updated.notes}`,
        patientCategory: patient?.category,
        patientAge: patient?.age,
        language: auth.user.preferredLanguage,
      });
      if (triggered.length > 0) {
        persistedAlerts = await persistTriggeredAlerts({
          triggered,
          patientId: updated.patientId,
          visitId: updated.id,
          actorId: auth.user.id,
          snapshot: {
            vitals: updated.vitalsJson,
            symptomsText: updated.symptomsText,
          },
        });
      }
    }

    return NextResponse.json({ visit: updated, triggeredAlerts: persistedAlerts });
  } catch {
    return NextResponse.json({ error: "Unable to update visit." }, { status: 500 });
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
  const deleted = await db.delete(visits).where(eq(visits.id, numericId)).returning();
  if (deleted.length === 0) {
    return NextResponse.json({ error: "Visit not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: numericId });
}
