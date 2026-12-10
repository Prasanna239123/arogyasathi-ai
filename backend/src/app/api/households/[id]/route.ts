import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { households, patients } from "@/db/schema";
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
    return NextResponse.json({ error: "Invalid household ID." }, { status: 400 });
  }

  const rows = await db.select().from(households).where(eq(households.id, numericId)).limit(1);
  if (rows.length === 0) {
    return NextResponse.json({ error: "Household not found." }, { status: 404 });
  }

  const members = await db.select().from(patients).where(eq(patients.householdId, numericId));
  return NextResponse.json({ household: rows[0], members });
}

const patchHouseholdSchema = z.object({
  headName: z.string().min(2).max(120).optional(),
  village: z.string().min(2).max(120).optional(),
  ward: z.string().max(60).optional(),
  address: z.string().min(3).max(300).optional(),
  phone: z.string().max(40).optional(),
  riskCategory: z.enum(["low", "moderate", "high", "critical"]).optional(),
  waterSource: z.string().max(80).optional(),
  notes: z.string().max(1000).optional(),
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
    return NextResponse.json({ error: "Invalid household ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchHouseholdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid household update payload." }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(households)
      .where(eq(households.id, numericId))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Household not found." }, { status: 404 });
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
      .update(households)
      .set({
        ...updates,
        version: existing[0].version + 1,
        updatedAt: new Date(),
      })
      .where(eq(households.id, numericId))
      .returning();

    return NextResponse.json({ household: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update household." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid household ID." }, { status: 400 });
  }

  const deleted = await db
    .delete(households)
    .where(eq(households.id, numericId))
    .returning();

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Household not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: numericId });
}
