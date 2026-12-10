import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { indexProtocolDocument } from "@/lib/rag/processor";

export async function POST(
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
    const result = await indexProtocolDocument(numericId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Re-indexing failed.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
