import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, and } from "drizzle-orm";
import { db } from "@/db";
import { followUps, patients, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const status = (searchParams.get("status") || "").trim();
  const filters = [];
  if (status && status !== "all") {
    filters.push(eq(followUps.status, status));
  }

  const rows = await db
    .select({
      followUp: followUps,
      patientName: patients.fullName,
      patientCode: patients.patientCode,
      workerName: users.name,
    })
    .from(followUps)
    .innerJoin(patients, eq(followUps.patientId, patients.id))
    .innerJoin(users, eq(followUps.workerId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(followUps.dueDate))
    .limit(100);

  return NextResponse.json({
    followUps: rows.map((r) => ({
      ...r.followUp,
      patientName: r.patientName,
      patientCode: r.patientCode,
      workerName: r.workerName,
    })),
  });
}

const createFollowUpSchema = z.object({
  patientId: z.number().int().positive(),
  visitId: z.number().int().positive().nullable().optional(),
  title: z.string().min(3).max(200),
  dueDate: z.string(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  status: z.enum(["pending", "completed", "overdue", "cancelled"]).default("pending"),
  notes: z.string().max(1000).default(""),
  clientOperationId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createFollowUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid follow-up payload." }, { status: 400 });
    }

    if (parsed.data.clientOperationId) {
      const existing = await db
        .select()
        .from(followUps)
        .where(eq(followUps.clientOperationId, parsed.data.clientOperationId))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ followUp: existing[0], deduplicated: true });
      }
    }

    const due = new Date(parsed.data.dueDate);
    if (Number.isNaN(due.getTime())) {
      return NextResponse.json({ error: "Invalid due date." }, { status: 400 });
    }

    const [created] = await db
      .insert(followUps)
      .values({
        patientId: parsed.data.patientId,
        visitId: parsed.data.visitId ?? null,
        workerId: auth.user.id,
        title: parsed.data.title.trim(),
        dueDate: due,
        priority: parsed.data.priority,
        status: parsed.data.status,
        notes: parsed.data.notes.trim(),
        completedAt: parsed.data.status === "completed" ? new Date() : null,
        clientOperationId: parsed.data.clientOperationId ?? null,
      })
      .returning();

    return NextResponse.json({ followUp: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to create follow-up." }, { status: 500 });
  }
}
