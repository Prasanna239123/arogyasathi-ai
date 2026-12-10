import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { protocolDocuments, documentChunks } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { indexProtocolDocument } from "@/lib/rag/processor";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  const docs = await db
    .select()
    .from(protocolDocuments)
    .where(eq(protocolDocuments.id, numericId))
    .limit(1);
  if (docs.length === 0) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const chunks = await db
    .select({
      id: documentChunks.id,
      chunkIndex: documentChunks.chunkIndex,
      pageNumber: documentChunks.pageNumber,
      content: documentChunks.content,
      language: documentChunks.language,
      tokenCount: documentChunks.tokenCount,
      embeddingModel: documentChunks.embeddingModel,
      conceptsJson: documentChunks.conceptsJson,
    })
    .from(documentChunks)
    .where(eq(documentChunks.documentId, numericId))
    .orderBy(asc(documentChunks.chunkIndex));

  return NextResponse.json({ document: docs[0], chunks });
}

const reviewDocumentSchema = z.object({
  approvalStatus: z.enum(["draft", "pending_review", "approved", "rejected", "archived"]).optional(),
  reviewNotes: z.string().max(1000).optional(),
  title: z.string().min(3).max(240).optional(),
  version: z.string().min(1).max(40).optional(),
  translationSummary: z
    .object({
      targetLanguage: z.enum(["en", "te", "hi"]),
      translatedSummary: z.string().min(3).max(2000),
      reviewed: z.boolean().default(false),
    })
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, ["protocol_reviewer", "admin"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = reviewDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid protocol review payload." }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(protocolDocuments)
      .where(eq(protocolDocuments.id, numericId))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const doc = existing[0];
    const nextMeta = {
      ...(doc.translationMetadataJson || { originalLanguage: doc.language, translations: {} }),
    };

    if (parsed.data.translationSummary) {
      const ts = parsed.data.translationSummary;
      nextMeta.translations = {
        ...(nextMeta.translations || {}),
        [ts.targetLanguage]: {
          translatedSummary: ts.translatedSummary,
          reviewed: ts.reviewed,
          reviewedBy: ts.reviewed ? auth.user.name : null,
          reviewedAt: ts.reviewed ? new Date().toISOString() : null,
        },
      };
    }

    await db
      .update(protocolDocuments)
      .set({
        approvalStatus: parsed.data.approvalStatus ?? doc.approvalStatus,
        reviewNotes: parsed.data.reviewNotes ?? doc.reviewNotes,
        title: parsed.data.title ?? doc.title,
        version: parsed.data.version ?? doc.version,
        reviewedById: auth.user.id,
        reviewedAt: new Date(),
        translationMetadataJson: nextMeta,
        updatedAt: new Date(),
      })
      .where(eq(protocolDocuments.id, numericId));

    // Automatically re-evaluate retrieval index: approved => indexed; non-approved => removed from active chunks
    const indexing = await indexProtocolDocument(numericId);

    const [updated] = await db
      .select()
      .from(protocolDocuments)
      .where(eq(protocolDocuments.id, numericId))
      .limit(1);

    return NextResponse.json({
      document: { ...updated, rawText: updated.rawText.slice(0, 600) },
      indexing,
    });
  } catch {
    return NextResponse.json({ error: "Unable to update protocol document." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, ["protocol_reviewer", "admin"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  const deleted = await db
    .delete(protocolDocuments)
    .where(eq(protocolDocuments.id, numericId))
    .returning();

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: numericId });
}
