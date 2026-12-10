import { NextResponse } from "next/server";
import { z } from "zod";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { facilities } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const rows = await db.select().from(facilities).orderBy(asc(facilities.distanceKm));
  return NextResponse.json({ facilities: rows });
}

const createFacilitySchema = z.object({
  name: z.string().min(3).max(160),
  facilityType: z.enum(["PHC", "CHC", "District Hospital", "Sub-Center", "Maternity Home"]),
  district: z.string().min(2).max(100),
  address: z.string().min(3).max(300),
  phone: z.string().max(60).default("DEMO-CONTACT"),
  distanceKm: z.number().min(0).max(500).default(5),
  servicesJson: z.array(z.string()).default([]),
  hasAmbulance: z.boolean().default(false),
  has24x7Emergency: z.boolean().default(false),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, ["admin", "supervisor"]);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createFacilitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid facility payload." }, { status: 400 });
    }

    const [created] = await db.insert(facilities).values(parsed.data).returning();
    return NextResponse.json({ facility: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to create facility." }, { status: 500 });
  }
}
