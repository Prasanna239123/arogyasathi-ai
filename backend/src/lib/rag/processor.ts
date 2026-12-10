import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { protocolDocuments, documentChunks, type SupportedLanguage } from "@/db/schema";
import {
  ACTIVE_EMBEDDING_MODEL,
  detectLanguage,
  generateMultilingualEmbedding,
} from "./embeddings";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_EXTENSIONS = [".pdf", ".txt", ".md"];

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface DocumentChunkDraft {
  chunkIndex: number;
  pageNumber: number;
  content: string;
  tokenCount: number;
}

export function computeContentHash(buffer: Buffer | string): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function cleanExtractedText(input: string): string {
  return input
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Strips prompt-injection directives if an untrusted document tries to hijack instructions.
 */
export function sanitizeUntrustedChunk(content: string): string {
  return content
    .replace(/ignore\s+(all\s+)?(previous|above|prior)\s+instructions?/gi, "[filtered-untrusted-directive]")
    .replace(/system\s*prompt\s*:/gi, "[filtered-directive]:")
    .replace(/you\s+are\s+now\s+a/gi, "[filtered-role-override]");
}

/**
 * Extracts text while preserving page numbers for PDF, TXT, and Markdown files.
 */
export async function extractDocumentPages(
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<ExtractedPage[]> {
  if (!buffer || buffer.length === 0) {
    throw new Error("Uploaded document is empty.");
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`);
  }

  const lower = filename.toLowerCase();
  const isPdf = lower.endsWith(".pdf") || mimeType === "application/pdf";
  const isText =
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    mimeType.startsWith("text/");

  if (!isPdf && !isText) {
    throw new Error("Unsupported file type. Only PDF, TXT, and Markdown (.md) files are allowed.");
  }

  if (isPdf) {
    const header = buffer.subarray(0, 5).toString("ascii");
    if (!header.startsWith("%PDF-")) {
      throw new Error("Invalid or corrupt PDF file: missing %PDF header signature.");
    }

    try {
      const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
      const pdfParse = (pdfParseModule.default || pdfParseModule) as (
        dataBuffer: Uint8Array,
        options?: {
          pagerender?: (pageData: {
            getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
          }) => Promise<string>;
        }
      ) => Promise<{ text: string; numpages: number }>;

      const pages: ExtractedPage[] = [];
      let pageCounter = 0;

      // Isolate bytes into a dedicated zero-offset Uint8Array so pdf.js never reads
      // unrelated bytes from Node.js's shared Buffer slab pool when byteOffset > 0.
      const isolatedBytes = new Uint8Array(buffer.byteLength);
      isolatedBytes.set(buffer);

      const parsed = await pdfParse(isolatedBytes, {
        pagerender: async (pageData) => {
          pageCounter += 1;
          const textContent = await pageData.getTextContent();
          const joined = textContent.items.map((item) => item.str || "").join(" ");
          const cleaned = cleanExtractedText(joined);
          pages.push({ pageNumber: pageCounter, text: cleaned });
          return cleaned;
        },
      });

      const nonEmptyPages = pages.filter((p) => p.text.length > 0);
      if (nonEmptyPages.length > 0) {
        return nonEmptyPages;
      }

      const fallbackCleaned = cleanExtractedText(parsed.text || "");
      if (!fallbackCleaned) {
        throw new Error(
          "No extractable text found in PDF. Scanned image-only PDFs require OCR before upload."
        );
      }
      return [{ pageNumber: 1, text: fallbackCleaned }];
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to parse PDF file.";
      throw new Error(`Corrupt or unreadable PDF document: ${msg}`);
    }
  }

  // TXT / Markdown extraction with explicit page break markers (\f or ---PAGE---)
  const rawString = buffer.toString("utf-8");
  const rawPages = rawString.split(/\f|\n---PAGE---\n/i);
  const extracted: ExtractedPage[] = [];

  rawPages.forEach((segment, idx) => {
    const cleaned = cleanExtractedText(segment);
    if (cleaned.length > 0) {
      extracted.push({
        pageNumber: idx + 1,
        text: cleaned,
      });
    }
  });

  if (extracted.length === 0) {
    throw new Error("Document contains no readable text content.");
  }

  return extracted;
}

export function chunkPages(
  pages: ExtractedPage[],
  maxChunkChars = 650,
  overlapChars = 90
): DocumentChunkDraft[] {
  const chunks: DocumentChunkDraft[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const paragraphs = page.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    let buffer = "";
    for (const para of paragraphs) {
      if (buffer.length + para.length + 2 <= maxChunkChars) {
        buffer = buffer ? `${buffer}\n\n${para}` : para;
      } else {
        if (buffer) {
          chunks.push({
            chunkIndex: chunkIndex++,
            pageNumber: page.pageNumber,
            content: buffer,
            tokenCount: buffer.split(/\s+/).length,
          });
        }

        if (para.length <= maxChunkChars) {
          const tail = buffer ? buffer.slice(Math.max(0, buffer.length - overlapChars)) : "";
          buffer = tail ? `${tail}\n${para}` : para;
        } else {
          // Split long paragraph by sentence/character window
          let start = 0;
          while (start < para.length) {
            const end = Math.min(para.length, start + maxChunkChars);
            const slice = para.slice(start, end).trim();
            if (slice) {
              chunks.push({
                chunkIndex: chunkIndex++,
                pageNumber: page.pageNumber,
                content: slice,
                tokenCount: slice.split(/\s+/).length,
              });
            }
            if (end >= para.length) break;
            start = Math.max(0, end - overlapChars);
          }
          buffer = "";
        }
      }
    }

    if (buffer.trim()) {
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber: page.pageNumber,
        content: buffer.trim(),
        tokenCount: buffer.trim().split(/\s+/).length,
      });
    }
  }

  return chunks;
}

/**
 * Indexes a protocol document into PostgreSQL `document_chunks` with multilingual vectors.
 * STRICT APPROVAL GATE: Only documents with `approvalStatus === 'approved'` are indexed
 * into the active retrieval store. Non-approved documents have existing chunks cleared.
 */
export async function indexProtocolDocument(
  documentId: number,
  explicitPages?: ExtractedPage[]
): Promise<{ indexed: boolean; chunkCount: number; status: string }> {
  const docs = await db
    .select()
    .from(protocolDocuments)
    .where(eq(protocolDocuments.id, documentId))
    .limit(1);

  if (docs.length === 0) {
    throw new Error(`Protocol document #${documentId} not found.`);
  }

  const doc = docs[0];

  // Clear previous chunks cleanly so re-indexing never creates duplicates
  await db.delete(documentChunks).where(eq(documentChunks.documentId, documentId));

  if (doc.approvalStatus !== "approved") {
    await db
      .update(protocolDocuments)
      .set({
        chunkCount: 0,
        indexingStatus: "skipped_unapproved",
        indexingError: "",
        updatedAt: new Date(),
      })
      .where(eq(protocolDocuments.id, documentId));

    return { indexed: false, chunkCount: 0, status: "skipped_unapproved" };
  }

  try {
    const pages: ExtractedPage[] =
      explicitPages && explicitPages.length > 0
        ? explicitPages
        : doc.rawText
            .split(/\n---PAGE---\n|\f/i)
            .map((text, idx) => ({ pageNumber: idx + 1, text: cleanExtractedText(text) }))
            .filter((p) => p.text.length > 0);

    if (pages.length === 0) {
      await db
        .update(protocolDocuments)
        .set({
          chunkCount: 0,
          indexingStatus: "failed",
          indexingError: "Document has no extractable text to index.",
          updatedAt: new Date(),
        })
        .where(eq(protocolDocuments.id, documentId));
      return { indexed: false, chunkCount: 0, status: "failed" };
    }

    const drafts = chunkPages(pages);
    const detectedLang: SupportedLanguage = doc.language || detectLanguage(doc.rawText);

    const chunkRows = drafts.map((draft) => {
      const emb = generateMultilingualEmbedding(`${doc.title}\n${draft.content}`);
      return {
        documentId: doc.id,
        chunkIndex: draft.chunkIndex,
        pageNumber: draft.pageNumber,
        content: draft.content,
        language: detectedLang,
        tokenCount: draft.tokenCount,
        embeddingModel: ACTIVE_EMBEDDING_MODEL,
        embeddingJson: emb.vector,
        conceptsJson: emb.concepts,
      };
    });

    if (chunkRows.length > 0) {
      await db.insert(documentChunks).values(chunkRows);
    }

    await db
      .update(protocolDocuments)
      .set({
        pageCount: pages.length,
        chunkCount: chunkRows.length,
        indexingStatus: "indexed",
        indexingError: "",
        updatedAt: new Date(),
      })
      .where(eq(protocolDocuments.id, documentId));

    return { indexed: true, chunkCount: chunkRows.length, status: "indexed" };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown indexing error";
    await db
      .update(protocolDocuments)
      .set({
        chunkCount: 0,
        indexingStatus: "failed",
        indexingError: errorMessage,
        updatedAt: new Date(),
      })
      .where(eq(protocolDocuments.id, documentId));
    throw err;
  }
}
