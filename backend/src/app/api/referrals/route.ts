import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, and } from "drizzle-orm";
import { db } from "@/db";
import { referrals, patients, facilities, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const status = (searchParams.get("status") || "").trim();
  const urgency = (searchParams.get("urgency") || "").trim();

  const filters = [];
  if (status && status !== "all") filters.push(eq(referrals.status, status));
  if (urgency && urgency !== "all") filters.push(eq(referrals.urgency, urgency));

  const rows = await db
    .select({
      referral: referrals,
      patientName: patients.fullName,
      patientCode: patients.patientCode,
      facilityName: facilities.name,
      facilityType: facilities.facilityType,
      workerName: users.name,
    })
    .from(referrals)
    .innerJoin(patients, eq(referrals.patientId, patients.id))
    .innerJoin(facilities, eq(referrals.facilityId, facilities.id))
    .innerJoin(users, eq(referrals.workerId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(referrals.createdAt))
    .limit(100);

  return NextResponse.json({
    referrals: rows.map((r) => ({
      ...r.referral,
      patientName: r.patientName,
      patientCode: r.patientCode,
      facilityName: r.facilityName,
      facilityType: r.facilityType,
      workerName: r.workerName,
    })),
  });
}

const createReferralSchema = z.object({
  patientId: z.number().int().positive(),
  visitId: z.number().int().positive().nullable().optional(),
  facilityId: z.number().int().positive(),
  urgency: z.enum(["routine", "urgent", "emergency"]).default("routine"),
  reason: z.string().min(4).max(1000),
  transportArranged: z.boolean().default(false),
  outcomeNotes: z.string().max(1000).default(""),
  clientOperationId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createReferralSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid referral payload." }, { status: 400 });
    }

    if (parsed.data.clientOperationId) {
      const existing = await db
        .select()
        .from(referrals)
        .where(eq(referrals.clientOperationId, parsed.data.clientOperationId))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ referral: existing[0], deduplicated: true });
      }
    }

    const [created] = await db
      .insert(referrals)
      .values({
        patientId: parsed.data.patientId,
        visitId: parsed.data.visitId ?? null,
        facilityId: parsed.data.facilityId,
        workerId: auth.user.id,
        urgency: parsed.data.urgency,
        reason: parsed.data.reason.trim(),
        status: "pending",
        transportArranged: parsed.data.transportArranged,
        outcomeNotes: parsed.data.outcomeNotes.trim(),
        clientOperationId: parsed.data.clientOperationId ?? null,
      })
      .returning();

    return NextResponse.json({ referral: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to create referral." }, { status: 500 });
  }
}
