import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, ilike, or, and, count } from "drizzle-orm";
import { db } from "@/db";
import { patients, households, type RiskLevel } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const category = (searchParams.get("category") || "").trim();
  const risk = (searchParams.get("risk") || "").trim();
  const householdIdParam = searchParams.get("householdId");
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || "50")));
  const offset = (page - 1) * limit;

  const filters = [];
  if (search) {
    filters.push(
      or(
        ilike(patients.fullName, `%${search}%`),
        ilike(patients.patientCode, `%${search}%`),
        ilike(patients.knownConditions, `%${search}%`)
      )
    );
  }
  if (category && category !== "all") {
    filters.push(eq(patients.category, category));
  }
  if (risk && risk !== "all") {
    filters.push(eq(patients.riskLevel, risk as RiskLevel));
  }
  if (householdIdParam && Number.isInteger(Number(householdIdParam))) {
    filters.push(eq(patients.householdId, Number(householdIdParam)));
  }

  const whereClause = filters.length > 0 ? and(...filters) : undefined;

  const rows = await db
    .select({
      patient: patients,
      household: households,
    })
    .from(patients)
    .leftJoin(households, eq(patients.householdId, households.id))
    .where(whereClause)
    .orderBy(desc(patients.updatedAt))
    .limit(limit)
    .offset(offset);

  const [{ value: total }] = await db
    .select({ value: count() })
    .from(patients)
    .where(whereClause);

  return NextResponse.json({
    patients: rows.map((r) => ({
      ...r.patient,
      householdCode: r.household?.householdCode || null,
      village: r.household?.village || null,
    })),
    pagination: { page, limit, total },
  });
}

const createPatientSchema = z.object({
  patientCode: z.string().min(3).max(40).optional(),
  householdId: z.number().int().positive().nullable().optional(),
  fullName: z.string().min(2).max(120),
  age: z.number().int().min(0).max(120),
  gender: z.enum(["female", "male", "other"]).default("female"),
  phone: z.string().max(40).default(""),
  category: z.enum(["maternal", "pediatric", "general", "chronic", "elderly"]).default("general"),
  bloodGroup: z.string().max(15).default("Unknown"),
  riskLevel: z.enum(["low", "moderate", "high", "critical"]).default("low"),
  knownConditions: z.string().max(500).default(""),
  preferredLanguage: z.enum(["en", "te", "hi"]).default("en"),
  clientOperationId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createPatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed for patient data.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.clientOperationId) {
      const existing = await db
        .select()
        .from(patients)
        .where(eq(patients.clientOperationId, parsed.data.clientOperationId))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ patient: existing[0], deduplicated: true }, { status: 200 });
      }
    }

    const code = parsed.data.patientCode || `PAT-${Date.now().toString().slice(-6)}`;

    const [created] = await db
      .insert(patients)
      .values({
        patientCode: code,
        householdId: parsed.data.householdId ?? null,
        fullName: parsed.data.fullName.trim(),
        age: parsed.data.age,
        gender: parsed.data.gender,
        phone: parsed.data.phone.trim(),
        category: parsed.data.category,
        bloodGroup: parsed.data.bloodGroup.trim(),
        riskLevel: parsed.data.riskLevel,
        knownConditions: parsed.data.knownConditions.trim(),
        preferredLanguage: parsed.data.preferredLanguage,
        clientOperationId: parsed.data.clientOperationId ?? null,
      })
      .returning();

    return NextResponse.json({ patient: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/patients error:", err);
    return NextResponse.json({ error: "Unable to create patient." }, { status: 500 });
  }
}
