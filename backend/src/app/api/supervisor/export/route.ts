import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { patients, visits, referrals, safetyAlerts, households } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

function csvEscape(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(","));
  }
  return lines.join("\n");
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, ["supervisor", "admin"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const type = (searchParams.get("type") || "patients").toLowerCase();

  let csv = "";
  let filename = `arogyasathi-${type}-synthetic-demo.csv`;

  if (type === "patients") {
    const rows = await db.select().from(patients).orderBy(desc(patients.createdAt));
    // Privacy-respecting export: omit phone number in aggregate CSV
    csv = toCsv(
      ["id", "patientCode", "fullName", "age", "gender", "category", "riskLevel", "preferredLanguage"],
      rows as unknown as Array<Record<string, unknown>>
    );
  } else if (type === "households") {
    const rows = await db.select().from(households).orderBy(desc(households.createdAt));
    csv = toCsv(
      ["id", "householdCode", "headName", "village", "ward", "riskCategory", "waterSource"],
      rows as unknown as Array<Record<string, unknown>>
    );
  } else if (type === "visits") {
    const rows = await db.select().from(visits).orderBy(desc(visits.scheduledAt));
    csv = toCsv(
      ["id", "patientId", "workerId", "visitType", "status", "scheduledAt", "completedAt", "symptomsText"],
      rows as unknown as Array<Record<string, unknown>>
    );
  } else if (type === "referrals") {
    const rows = await db.select().from(referrals).orderBy(desc(referrals.createdAt));
    csv = toCsv(
      ["id", "patientId", "facilityId", "urgency", "status", "transportArranged", "reason", "outcomeNotes"],
      rows as unknown as Array<Record<string, unknown>>
    );
  } else if (type === "alerts") {
    const rows = await db.select().from(safetyAlerts).orderBy(desc(safetyAlerts.createdAt));
    csv = toCsv(
      ["id", "ruleCode", "severity", "status", "title", "escalatedTo", "reviewNotes", "createdAt"],
      rows as unknown as Array<Record<string, unknown>>
    );
  } else {
    return NextResponse.json({ error: "Unsupported export type." }, { status: 400 });
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
