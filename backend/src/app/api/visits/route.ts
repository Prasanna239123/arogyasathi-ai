import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, and } from "drizzle-orm";
import { db } from "@/db";
import { visits, patients, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { evaluateSafetyRules, persistTriggeredAlerts } from "@/lib/safety/engine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const status = (searchParams.get("status") || "").trim();
  const patientId = searchParams.get("patientId");

  const filters = [];
  if (status && status !== "all") {
    filters.push(eq(visits.status, status));
  }
  if (patientId && Number.isInteger(Number(patientId))) {
    filters.push(eq(visits.patientId, Number(patientId)));
  }

  const rows = await db
    .select({
      visit: visits,
      patientName: patients.fullName,
      patientCode: patients.patientCode,
      patientCategory: patients.category,
      workerName: users.name,
    })
    .from(visits)
    .innerJoin(patients, eq(visits.patientId, patients.id))
    .innerJoin(users, eq(visits.workerId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(visits.scheduledAt))
    .limit(100);

  return NextResponse.json({
    visits: rows.map((r) => ({
      ...r.visit,
      patientName: r.patientName,
      patientCode: r.patientCode,
      patientCategory: r.patientCategory,
      workerName: r.workerName,
    })),
  });
}

const vitalsSchema = z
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
  .default({});

const createVisitSchema = z.object({
  patientId: z.number().int().positive(),
  householdId: z.number().int().positive().nullable().optional(),
  visitType: z
    .enum(["antenatal", "postnatal", "immunization", "general_checkup", "follow_up", "emergency_triage"])
    .default("general_checkup"),
  status: z.enum(["scheduled", "in_progress", "completed", "missed"]).default("scheduled"),
  scheduledAt: z.string(),
  vitalsJson: vitalsSchema,
  symptomsText: z.string().max(2000).default(""),
  notes: z.string().max(2000).default(""),
  clientOperationId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createVisitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid visit payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.clientOperationId) {
      const existing = await db
        .select()
        .from(visits)
        .where(eq(visits.clientOperationId, parsed.data.clientOperationId))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ visit: existing[0], deduplicated: true, triggeredAlerts: [] });
      }
    }

    const patientRows = await db
      .select()
      .from(patients)
      .where(eq(patients.id, parsed.data.patientId))
      .limit(1);
    if (patientRows.length === 0) {
      return NextResponse.json({ error: "Selected patient does not exist." }, { status: 404 });
    }
    const patient = patientRows[0];

    const scheduledDate = new Date(parsed.data.scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      return NextResponse.json({ error: "Invalid scheduledAt timestamp." }, { status: 400 });
    }

    const [created] = await db
      .insert(visits)
      .values({
        patientId: patient.id,
        householdId: parsed.data.householdId ?? patient.householdId ?? null,
        workerId: auth.user.id,
        visitType: parsed.data.visitType,
        status: parsed.data.status,
        scheduledAt: scheduledDate,
        completedAt: parsed.data.status === "completed" ? new Date() : null,
        vitalsJson: parsed.data.vitalsJson,
        symptomsText: parsed.data.symptomsText.trim(),
        notes: parsed.data.notes.trim(),
        clientOperationId: parsed.data.clientOperationId ?? null,
      })
      .returning();

    // Immediately run deterministic safety engine (zero LLM delay)
    const triggered = await evaluateSafetyRules({
      vitals: parsed.data.vitalsJson,
      symptomsText: `${parsed.data.symptomsText} ${parsed.data.notes}`,
      patientCategory: patient.category,
      patientAge: patient.age,
      language: auth.user.preferredLanguage,
    });

    const persistedAlerts =
      triggered.length > 0
        ? await persistTriggeredAlerts({
            triggered,
            patientId: patient.id,
            visitId: created.id,
            actorId: auth.user.id,
            snapshot: {
              vitals: parsed.data.vitalsJson,
              symptomsText: parsed.data.symptomsText,
              visitType: parsed.data.visitType,
            },
          })
        : [];

    return NextResponse.json(
      {
        visit: created,
        triggeredRules: triggered,
        triggeredAlerts: persistedAlerts,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/visits error:", err);
    return NextResponse.json({ error: "Unable to save visit." }, { status: 500 });
  }
}
