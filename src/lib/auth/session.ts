import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";

export const SESSION_COOKIE = "bz_session";
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
const SHORT_MS = 12 * 60 * 60 * 1000;

export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  role: "ADMIN" | "CLIENT";
  clientId: string | null;
  client: { id: string; businessName: string; timezone: string | null } | null;
  notificationsSeenAt: Date | null;
  sessionId: string;
};

export async function createSession(userId: string, remember: boolean): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const ttl = remember ? REMEMBER_MS : SHORT_MS;
  const userAgent = (await headers()).get("user-agent")?.slice(0, 255) ?? null;
  await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      remember,
      userAgent,
      expiresAt: new Date(Date.now() + ttl),
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // Without "Remember me" the cookie dies with the browser session.
    ...(remember ? { maxAge: Math.floor(REMEMBER_MS / 1000) } : {}),
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  }
  jar.delete(SESSION_COOKIE);
}

/** Revoke every session for a user (password reset, pause, delete). */
export async function revokeUserSessions(userId: string, exceptSessionId?: string) {
  await prisma.session.deleteMany({
    where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
  });
}

/** The signed-in user for this request, or null. Memoised per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 128) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: {
        include: {
          client: { select: { id: true, businessName: true, timezone: true, status: true } },
        },
      },
    },
  });
  if (!session || session.expiresAt.getTime() < Date.now()) return null;

  const { user } = session;
  if (user.role === "CLIENT") {
    // Client accounts must belong to an active client.
    if (!user.client || user.client.status !== "ACTIVE") return null;
  }

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    clientId: user.role === "CLIENT" ? user.clientId : null,
    client:
      user.role === "CLIENT" && user.client
        ? {
            id: user.client.id,
            businessName: user.client.businessName,
            timezone: user.client.timezone,
          }
        : null,
    notificationsSeenAt: user.notificationsSeenAt,
    sessionId: session.id,
  };
});
