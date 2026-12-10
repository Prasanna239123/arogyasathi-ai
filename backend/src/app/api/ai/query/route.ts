import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { runMultilingualRagQuery } from "@/lib/rag/engine";
import { ensureSeeded } from "@/db/seed";

const querySchema = z.object({
  query: z.string().min(1).max(1500),
  responseLanguage: z.enum(["en", "te", "hi"]).optional(),
  topK: z.number().int().min(1).max(6).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    await ensureSeeded();
    const body = await request.json();
    const parsed = querySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid question." }, { status: 400 });
    }

    const result = await runMultilingualRagQuery({
      query: parsed.data.query,
      responseLanguage: parsed.data.responseLanguage,
      userId: auth.user.id,
      topK: parsed.data.topK ?? 3,
      logQuery: true,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/ai/query error:", err);
    return NextResponse.json(
      { error: "Unable to process AI query at this time." },
      { status: 500 }
    );
  }
}
