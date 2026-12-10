import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, requireAuth, sanitizeUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const all = await db.select().from(users).orderBy(asc(users.id));
  return NextResponse.json({ users: all.map(sanitizeUser) });
}

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(120),
  password: z.string().min(8).max(100),
  role: z.enum(["health_worker", "supervisor", "admin", "protocol_reviewer"]),
  assignedArea: z.string().min(2).max(120).default("General Field Area"),
  preferredLanguage: z.enum(["en", "te", "hi"]).default("en"),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, ["admin"]);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid user data. Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const emailLower = parsed.data.email.trim().toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, emailLower)).limit(1);
    if (existing.length > 0) {
      return NextResponse.json({ error: "A user with this email already exists." }, { status: 409 });
    }

    const [created] = await db
      .insert(users)
      .values({
        email: emailLower,
        name: parsed.data.name.trim(),
        passwordHash: hashPassword(parsed.data.password),
        role: parsed.data.role,
        assignedArea: parsed.data.assignedArea.trim(),
        preferredLanguage: parsed.data.preferredLanguage,
      })
      .returning();

    return NextResponse.json({ user: sanitizeUser(created) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to create user." }, { status: 500 });
  }
}

const updateUserSchema = z.object({
  id: z.number().int().positive(),
  role: z.enum(["health_worker", "supervisor", "admin", "protocol_reviewer"]).optional(),
  active: z.boolean().optional(),
  assignedArea: z.string().min(2).max(120).optional(),
  preferredLanguage: z.enum(["en", "te", "hi"]).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth(request, ["admin"]);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid user update payload." }, { status: 400 });
    }

    const { id, ...updates } = parsed.data;
    const [updated] = await db
      .update(users)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    return NextResponse.json({ user: sanitizeUser(updated) });
  } catch {
    return NextResponse.json({ error: "Unable to update user." }, { status: 500 });
  }
}
