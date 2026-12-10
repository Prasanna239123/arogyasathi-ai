import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { safetyRules } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const rules = await db.select().from(safetyRules).orderBy(asc(safetyRules.ruleCode));
  return NextResponse.json({
    rules,
    notice: "All active rules are deterministic SYNTHETIC DEMO RULES — NOT FOR CLINICAL USE.",
  });
}
