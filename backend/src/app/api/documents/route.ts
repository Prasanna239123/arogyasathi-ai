import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { protocolDocuments, users, type SupportedLanguage, type ApprovalStatus } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import {
  ALLOWED_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  computeContentHash,
  extractDocumentPages,
  indexProtocolDocument,
} from "@/lib/rag/processor";
import { detectLanguage } from "@/lib/rag/embeddings";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const rows = await db
    .select({
      doc: protocolDocuments,
      uploaderName: users.name,
    })
    .from(protocolDocuments)
    .leftJoin(users, eq(protocolDocuments.uploadedById, users.id))
    .orderBy(desc(protocolDocuments.updatedAt));

  return NextResponse.json({
    documents: rows.map((r) => ({
      ...r.doc,
      rawText: r.doc.rawText.slice(0, 600),
      uploaderName: r.uploaderName || "System",
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const contentType = request.headers.get("content-type") || "";
    let title = "";
    let filename = "";
    let mimeType = "text/plain";
    let language: SupportedLanguage | undefined;
    let category = "general_protocol";
    let version = "1.0";
    let requestedStatus: ApprovalStatus = "pending_review";
    let fileBuffer: Buffer;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "A PDF, TXT, or Markdown file is required." }, { status: 400 });
      }
      if (file.size === 0) {
        return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: `File size exceeds ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB limit.` },
          { status: 413 }
        );
      }

      filename = file.name || "protocol.txt";
      const lower = filename.toLowerCase();
      if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        return NextResponse.json(
          { error: "Only PDF (.pdf), plain text (.txt), and Markdown (.md) files are supported." },
          { status: 400 }
        );
      }

      mimeType = file.type || (lower.endsWith(".pdf") ? "application/pdf" : "text/plain");
      title = String(formData.get("title") || filename.replace(/\.[^.]+$/, "")).trim();
      const langRaw = String(formData.get("language") || "").trim();
      if (langRaw === "en" || langRaw === "te" || langRaw === "hi") {
        language = langRaw;
      }
      category = String(formData.get("category") || "general_protocol").trim();
      version = String(formData.get("version") || "1.0").trim();
      const statusRaw = String(formData.get("approvalStatus") || "pending_review").trim();
      if (["draft", "pending_review", "approved"].includes(statusRaw)) {
        requestedStatus = statusRaw as ApprovalStatus;
      }

      const arrayBuf = await file.arrayBuffer();
      fileBuffer = Buffer.from(arrayBuf);
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      const rawContent = String(body.content || "").trim();
      if (!rawContent) {
        return NextResponse.json({ error: "Document content cannot be empty." }, { status: 400 });
      }
      title = String(body.title || "Untitled Protocol").trim();
      filename = String(body.filename || `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`).trim();
      mimeType = filename.endsWith(".txt") ? "text/plain" : "text/markdown";
      const langRaw = String(body.language || "").trim();
      if (langRaw === "en" || langRaw === "te" || langRaw === "hi") {
        language = langRaw;
      }
      category = String(body.category || "general_protocol").trim();
      version = String(body.version || "1.0").trim();
      const statusRaw = String(body.approvalStatus || "pending_review").trim();
      if (["draft", "pending_review", "approved"].includes(statusRaw)) {
        requestedStatus = statusRaw as ApprovalStatus;
      }
      fileBuffer = Buffer.from(rawContent, "utf-8");
    }

    // Only protocol_reviewer or admin can directly approve on upload
    const finalStatus: ApprovalStatus =
      requestedStatus === "approved" && !["protocol_reviewer", "admin"].includes(auth.user.role)
        ? "pending_review"
        : requestedStatus;

    // Extract text & preserve page numbers (throws clear errors for corrupt/empty files)
    const pages = await extractDocumentPages(fileBuffer, filename, mimeType);
    const joinedText = pages.map((p) => p.text).join("\n---PAGE---\n");
    const contentHash = computeContentHash(joinedText);

    // Prevent duplicate indexing
    const duplicate = await db
      .select()
      .from(protocolDocuments)
      .where(eq(protocolDocuments.contentHash, contentHash))
      .limit(1);

    if (duplicate.length > 0) {
      return NextResponse.json(
        {
          error: `Duplicate document detected. Already exists as "${duplicate[0].title}" (ID #${duplicate[0].id}). Use Re-index if you wish to refresh embeddings.`,
          duplicateDocumentId: duplicate[0].id,
        },
        { status: 409 }
      );
    }

    const detectedLang: SupportedLanguage = language || detectLanguage(joinedText);

    const [created] = await db
      .insert(protocolDocuments)
      .values({
        title: title || filename,
        filename,
        mimeType,
        fileSizeBytes: fileBuffer.length,
        contentHash,
        language: detectedLang,
        category,
        version,
        approvalStatus: finalStatus,
        reviewNotes:
          finalStatus === "approved"
            ? `Approved on upload by ${auth.user.name}`
            : "Awaiting protocol reviewer approval before entering trusted RAG retrieval.",
        uploadedById: auth.user.id,
        reviewedById: finalStatus === "approved" ? auth.user.id : null,
        reviewedAt: finalStatus === "approved" ? new Date() : null,
        pageCount: pages.length,
        chunkCount: 0,
        indexingStatus: finalStatus === "approved" ? "pending" : "skipped_unapproved",
        rawText: joinedText,
        translationMetadataJson: {
          originalLanguage: detectedLang,
          translations: {},
        },
      })
      .returning();

    const indexResult = await indexProtocolDocument(created.id, pages);
    const [refreshed] = await db
      .select()
      .from(protocolDocuments)
      .where(eq(protocolDocuments.id, created.id))
      .limit(1);

    return NextResponse.json(
      {
        document: { ...refreshed, rawText: refreshed.rawText.slice(0, 600) },
        indexing: indexResult,
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to process uploaded document.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
