import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { followUps } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

const patchFollowUpSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  dueDate: z.string().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  status: z.enum(["pending", "completed", "overdue", "cancelled"]).optional(),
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
    return NextResponse.json({ error: "Invalid follow-up ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchFollowUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid follow-up update." }, { status: 400 });
    }

    const existing = await db.select().from(followUps).where(eq(followUps.id, numericId)).limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Follow-up not found." }, { status: 404 });
    }

    const { expectedVersion, dueDate, ...rest } = parsed.data;
    if (expectedVersion !== undefined && existing[0].version !== expectedVersion) {
      return NextResponse.json(
        { error: "Version conflict detected.", conflict: true, serverRecord: existing[0] },
        { status: 409 }
      );
    }

    const updates: Record<string, unknown> = {
      ...rest,
      version: existing[0].version + 1,
      updatedAt: new Date(),
    };
    if (dueDate) {
      const parsedDue = new Date(dueDate);
      if (!Number.isNaN(parsedDue.getTime())) updates.dueDate = parsedDue;
    }
    if (rest.status === "completed") {
      updates.completedAt = new Date();
    }

    const [updated] = await db
      .update(followUps)
      .set(updates)
      .where(eq(followUps.id, numericId))
      .returning();

    return NextResponse.json({ followUp: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update follow-up." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  const deleted = await db.delete(followUps).where(eq(followUps.id, numericId)).returning();
  if (deleted.length === 0) {
    return NextResponse.json({ error: "Follow-up not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: numericId });
}
