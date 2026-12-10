import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { syncOperations, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const rows = await db
    .select({
      op: syncOperations,
      userName: users.name,
    })
    .from(syncOperations)
    .leftJoin(users, eq(syncOperations.userId, users.id))
    .orderBy(desc(syncOperations.processedAt))
    .limit(50);

  return NextResponse.json({
    operations: rows.map((r) => ({
      ...r.op,
      userName: r.userName || "Unknown",
    })),
  });
}
