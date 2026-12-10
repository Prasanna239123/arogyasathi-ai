import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, and } from "drizzle-orm";
import { db } from "@/db";
import { safetyAlerts, safetyAuditLogs, patients, users, type SafetySeverity } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const severity = (searchParams.get("severity") || "").trim();
  const status = (searchParams.get("status") || "").trim();

  const filters = [];
  if (severity && severity !== "all") {
    filters.push(eq(safetyAlerts.severity, severity as SafetySeverity));
  }
  if (status && status !== "all") {
    filters.push(eq(safetyAlerts.status, status));
  }

  const rows = await db
    .select({
      alert: safetyAlerts,
      patientName: patients.fullName,
      patientCode: patients.patientCode,
    })
    .from(safetyAlerts)
    .leftJoin(patients, eq(safetyAlerts.patientId, patients.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(safetyAlerts.createdAt))
    .limit(100);

  const audits = await db
    .select({
      audit: safetyAuditLogs,
      actorName: users.name,
    })
    .from(safetyAuditLogs)
    .leftJoin(users, eq(safetyAuditLogs.actorId, users.id))
    .orderBy(desc(safetyAuditLogs.createdAt));

  const auditMap = new Map<number, Array<{ id: number; action: string; details: string; actorName: string; createdAt: Date }>>();
  for (const a of audits) {
    const list = auditMap.get(a.audit.alertId) || [];
    list.push({
      id: a.audit.id,
      action: a.audit.action,
      details: a.audit.details,
      actorName: a.actorName || "System",
      createdAt: a.audit.createdAt,
    });
    auditMap.set(a.audit.alertId, list);
  }

  return NextResponse.json({
    alerts: rows.map((r) => ({
      ...r.alert,
      patientName: r.patientName || "General Field Alert",
      patientCode: r.patientCode || null,
      auditHistory: auditMap.get(r.alert.id) || [],
    })),
  });
}

const createAlertSchema = z.object({
  patientId: z.number().int().positive().nullable().optional(),
  visitId: z.number().int().positive().nullable().optional(),
  ruleCode: z.string().min(2).max(50).default("DEMO-MANUAL-001"),
  severity: z.enum(["informational", "review_required", "urgent_attention", "emergency_concern"]),
  title: z.string().min(3).max(200),
  details: z.string().min(4).max(2000),
  clientOperationId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createAlertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid safety alert payload." }, { status: 400 });
    }

    if (parsed.data.clientOperationId) {
      const existing = await db
        .select()
        .from(safetyAlerts)
        .where(eq(safetyAlerts.clientOperationId, parsed.data.clientOperationId))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ alert: existing[0], deduplicated: true });
      }
    }

    const [created] = await db
      .insert(safetyAlerts)
      .values({
        patientId: parsed.data.patientId ?? null,
        visitId: parsed.data.visitId ?? null,
        ruleCode: parsed.data.ruleCode,
        severity: parsed.data.severity,
        title: parsed.data.title.startsWith("[SYNTHETIC DEMO]")
          ? parsed.data.title
          : `[SYNTHETIC DEMO] ${parsed.data.title}`,
        details: parsed.data.details,
        status: "open",
        createdById: auth.user.id,
        clientOperationId: parsed.data.clientOperationId ?? null,
      })
      .returning();

    await db.insert(safetyAuditLogs).values({
      alertId: created.id,
      actorId: auth.user.id,
      action: "created",
      details: `Safety alert recorded (${created.severity})`,
    });

    return NextResponse.json({ alert: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to create safety alert." }, { status: 500 });
  }
}
