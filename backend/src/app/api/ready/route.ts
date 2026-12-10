import { db } from "@/db";
import { sql, eq, count } from "drizzle-orm";
import { ensureSeeded } from "@/db/seed";
import { protocolDocuments, documentChunks, safetyRules, users } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    await ensureSeeded();

    const [{ value: userTotal }] = await db.select({ value: count() }).from(users);
    const [{ value: approvedDocs }] = await db
      .select({ value: count() })
      .from(protocolDocuments)
      .where(eq(protocolDocuments.approvalStatus, "approved"));
    const [{ value: chunksTotal }] = await db.select({ value: count() }).from(documentChunks);
    const [{ value: rulesTotal }] = await db
      .select({ value: count() })
      .from(safetyRules)
      .where(eq(safetyRules.approved, true));

    const ready = userTotal > 0 && approvedDocs > 0 && chunksTotal > 0 && rulesTotal > 0;
    return Response.json(
      {
        ready,
        checks: {
          database: true,
          seededUsers: userTotal,
          approvedProtocols: approvedDocs,
          indexedVectorChunks: chunksTotal,
          deterministicSafetyRules: rulesTotal,
        },
        timestamp: new Date().toISOString(),
      },
      { status: ready ? 200 : 503 }
    );
  } catch {
    return Response.json({ ready: false, error: "Readiness probe failed" }, { status: 503 });
  }
}
