import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import {
  attachSessionCookie,
  createSession,
  sanitizeUser,
  verifyPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid email and password (minimum 6 characters)." },
        { status: 400 }
      );
    }

    const emailLower = parsed.data.email.trim().toLowerCase();
    const rows = await db.select().from(users).where(eq(users.email, emailLower)).limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const user = rows[0];
    if (!user.active) {
      return NextResponse.json({ error: "This user account has been deactivated." }, { status: 403 });
    }

    const valid = verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const { token, expiresAt } = await createSession(user.id);
    const response = NextResponse.json({
      user: sanitizeUser(user),
      token,
      expiresAt: expiresAt.toISOString(),
    });
    attachSessionCookie(response, token, expiresAt);
    return response;
  } catch {
    return NextResponse.json({ error: "Unable to process login request." }, { status: 500 });
  }
}
