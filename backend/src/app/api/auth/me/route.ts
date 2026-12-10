import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser, requireAuth, sanitizeUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureSeeded();
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }
  return NextResponse.json({ authenticated: true, user });
}

const patchMeSchema = z.object({
  preferredLanguage: z.enum(["en", "te", "hi"]).optional(),
  assignedArea: z.string().min(2).max(120).optional(),
  name: z.string().min(2).max(120).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = patchMeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid profile update payload." }, { status: 400 });
    }

    const [updated] = await db
      .update(users)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(users.id, auth.user.id))
      .returning();

    return NextResponse.json({ user: sanitizeUser(updated) });
  } catch {
    return NextResponse.json({ error: "Failed to update user preferences." }, { status: 500 });
  }
}
