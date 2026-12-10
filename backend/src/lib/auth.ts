import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions, type UserRole, type SupportedLanguage } from "@/db/schema";

export const SESSION_COOKIE_NAME = "arogyasathi_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SafeUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  assignedArea: string;
  preferredLanguage: SupportedLanguage;
  active: boolean;
  createdAt: Date;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function sanitizeUser(user: typeof users.$inferSelect): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    assignedArea: user.assignedArea,
    preferredLanguage: user.preferredLanguage,
    active: user.active,
    createdAt: user.createdAt,
  };
}

export async function createSession(userId: number): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    tokenHash,
    userId,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function deleteSession(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function getCurrentUser(request?: Request): Promise<SafeUser | null> {
  let rawToken: string | undefined;

  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      rawToken = authHeader.slice(7).trim();
    }
    if (!rawToken) {
      const cookieHeader = request.headers.get("cookie") || "";
      const match = cookieHeader
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
      if (match) {
        rawToken = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
      }
    }
  }

  if (!rawToken) {
    try {
      const cookieStore = await cookies();
      rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch {
      // Outside request context
    }
  }

  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      user: users,
      session: sessions,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (rows.length === 0 || !rows[0].user.active) {
    return null;
  }

  return sanitizeUser(rows[0].user);
}

export async function requireAuth(
  request: Request,
  allowedRoles?: UserRole[]
): Promise<{ user: SafeUser; error?: undefined } | { user?: undefined; error: NextResponse }> {
  const user = await getCurrentUser(request);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Authentication required. Please sign in to access this resource." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json(
        {
          error: `Access denied. Required role: ${allowedRoles.join(" or ")}. Current role: ${user.role}.`,
        },
        { status: 403 }
      ),
    };
  }

  return { user };
}

export function attachSessionCookie(response: NextResponse, token: string, expiresAt: Date): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
