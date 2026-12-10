import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { referrals } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

const patchReferralSchema = z.object({
  status: z.enum(["pending", "accepted", "in_transit", "completed", "cancelled"]).optional(),
  urgency: z.enum(["routine", "urgent", "emergency"]).optional(),
  transportArranged: z.boolean().optional(),
  outcomeNotes: z.string().max(1000).optional(),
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
    return NextResponse.json({ error: "Invalid referral ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchReferralSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid referral update." }, { status: 400 });
    }

    const existing = await db.select().from(referrals).where(eq(referrals.id, numericId)).limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Referral not found." }, { status: 404 });
    }

    const { expectedVersion, ...updates } = parsed.data;
    if (expectedVersion !== undefined && existing[0].version !== expectedVersion) {
      return NextResponse.json(
        { error: "Version conflict detected.", conflict: true, serverRecord: existing[0] },
        { status: 409 }
      );
    }

    const [updated] = await db
      .update(referrals)
      .set({
        ...updates,
        version: existing[0].version + 1,
        updatedAt: new Date(),
      })
      .where(eq(referrals.id, numericId))
      .returning();

    return NextResponse.json({ referral: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update referral." }, { status: 500 });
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
  const deleted = await db.delete(referrals).where(eq(referrals.id, numericId)).returning();
  if (deleted.length === 0) {
    return NextResponse.json({ error: "Referral not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: numericId });
}
