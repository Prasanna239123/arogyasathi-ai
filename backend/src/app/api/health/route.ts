import { db } from "@/db";
import { sql, eq, count } from "drizzle-orm";
import { ensureSeeded } from "@/db/seed";
import { protocolDocuments, documentChunks, safetyRules } from "@/db/schema";
import { ACTIVE_EMBEDDING_MODEL } from "@/lib/rag/embeddings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    await ensureSeeded();

    const [{ value: approvedDocs }] = await db
      .select({ value: count() })
      .from(protocolDocuments)
      .where(eq(protocolDocuments.approvalStatus, "approved"));
    const [{ value: indexedChunks }] = await db.select({ value: count() }).from(documentChunks);
    const [{ value: activeRules }] = await db
      .select({ value: count() })
      .from(safetyRules)
      .where(eq(safetyRules.approved, true));

    return Response.json({
      ok: true,
      service: "ArogyaSathi AI",
      tagline: "When the Network Fails, Healthcare Support Doesn't.",
      status: "healthy",
      database: "connected",
      approvedDocuments: approvedDocs,
      indexedChunks,
      activeSafetyRules: activeRules,
      embeddingModel: ACTIVE_EMBEDDING_MODEL,
      llmProvider: process.env.LLM_PROVIDER || (process.env.OPENAI_API_KEY ? "openai" : "offline-grounded-rag"),
      disclaimer: "Hackathon Demo — Synthetic Data Only, Not Clinically Validated",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return Response.json(
      { ok: false, status: "unhealthy", error: "Database connectivity error" },
      { status: 500 }
    );
  }
}
