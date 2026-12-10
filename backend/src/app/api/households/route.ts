import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, ilike, or, count } from "drizzle-orm";
import { db } from "@/db";
import { households, patients } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || "50")));
  const offset = (page - 1) * limit;

  const whereClause = search
    ? or(
        ilike(households.headName, `%${search}%`),
        ilike(households.village, `%${search}%`),
        ilike(households.householdCode, `%${search}%`)
      )
    : undefined;

  const rows = await db
    .select()
    .from(households)
    .where(whereClause)
    .orderBy(desc(households.updatedAt))
    .limit(limit)
    .offset(offset);

  const [{ value: total }] = await db
    .select({ value: count() })
    .from(households)
    .where(whereClause);

  const allPatients = await db
    .select({ id: patients.id, householdId: patients.householdId })
    .from(patients);

  const memberCountMap = new Map<number, number>();
  for (const p of allPatients) {
    if (p.householdId) {
      memberCountMap.set(p.householdId, (memberCountMap.get(p.householdId) || 0) + 1);
    }
  }

  return NextResponse.json({
    households: rows.map((h) => ({
      ...h,
      memberCount: memberCountMap.get(h.id) || 0,
    })),
    pagination: { page, limit, total },
  });
}

const createHouseholdSchema = z.object({
  householdCode: z.string().min(3).max(40).optional(),
  headName: z.string().min(2).max(120),
  village: z.string().min(2).max(120),
  ward: z.string().max(60).default("Ward 1"),
  address: z.string().min(3).max(300),
  phone: z.string().max(40).default(""),
  assignedWorkerId: z.number().int().positive().nullable().optional(),
  riskCategory: z.enum(["low", "moderate", "high", "critical"]).default("low"),
  waterSource: z.string().max(80).default("Piped Water"),
  notes: z.string().max(1000).default(""),
  clientOperationId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createHouseholdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed for household data.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.clientOperationId) {
      const existing = await db
        .select()
        .from(households)
        .where(eq(households.clientOperationId, parsed.data.clientOperationId))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ household: existing[0], deduplicated: true }, { status: 200 });
      }
    }

    const code =
      parsed.data.householdCode || `HH-${Date.now().toString().slice(-6)}`;

    const [created] = await db
      .insert(households)
      .values({
        householdCode: code,
        headName: parsed.data.headName.trim(),
        village: parsed.data.village.trim(),
        ward: parsed.data.ward.trim(),
        address: parsed.data.address.trim(),
        phone: parsed.data.phone.trim(),
        assignedWorkerId: parsed.data.assignedWorkerId ?? auth.user.id,
        riskCategory: parsed.data.riskCategory,
        waterSource: parsed.data.waterSource.trim(),
        notes: parsed.data.notes.trim(),
        clientOperationId: parsed.data.clientOperationId ?? null,
      })
      .returning();

    return NextResponse.json({ household: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/households error:", err);
    return NextResponse.json({ error: "Unable to create household." }, { status: 500 });
  }
}
