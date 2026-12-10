import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { safetyAlerts, safetyAuditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

const patchAlertSchema = z.object({
  status: z.enum(["open", "acknowledged", "escalated", "resolved"]),
  reviewNotes: z.string().max(1000).optional(),
  escalatedTo: z.string().max(200).optional(),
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
    return NextResponse.json({ error: "Invalid alert ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = patchAlertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid alert update payload." }, { status: 400 });
    }

    // Resolving emergency/urgent alerts requires supervisor or admin sign-off
    if (
      parsed.data.status === "resolved" &&
      !["supervisor", "admin"].includes(auth.user.role)
    ) {
      return NextResponse.json(
        { error: "Supervisor or Admin role is required to resolve safety alerts." },
        { status: 403 }
      );
    }

    const existing = await db
      .select()
      .from(safetyAlerts)
      .where(eq(safetyAlerts.id, numericId))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Safety alert not found." }, { status: 404 });
    }

    const [updated] = await db
      .update(safetyAlerts)
      .set({
        status: parsed.data.status,
        reviewNotes: parsed.data.reviewNotes ?? existing[0].reviewNotes,
        escalatedTo: parsed.data.escalatedTo ?? existing[0].escalatedTo,
        reviewedById: auth.user.id,
        updatedAt: new Date(),
      })
      .where(eq(safetyAlerts.id, numericId))
      .returning();

    await db.insert(safetyAuditLogs).values({
      alertId: numericId,
      actorId: auth.user.id,
      action: parsed.data.status,
      details:
        [
          `Status changed to ${parsed.data.status}`,
          parsed.data.escalatedTo ? `Escalated to: ${parsed.data.escalatedTo}` : "",
          parsed.data.reviewNotes ? `Notes: ${parsed.data.reviewNotes}` : "",
        ]
          .filter(Boolean)
          .join(" | "),
    });

    return NextResponse.json({ alert: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update safety alert." }, { status: 500 });
  }
}
