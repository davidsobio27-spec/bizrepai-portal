import "server-only";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";

/** Pages: redirect to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Pages: admins only; clients are bounced to their overview. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/overview");
  return user;
}

export class AuthError extends Error {
  constructor(message = "Not authorised") {
    super(message);
  }
}

/** Server actions / route handlers: throw instead of redirecting. */
export async function assertUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Please sign in again.");
  return user;
}

export async function assertAdmin(): Promise<CurrentUser> {
  const user = await assertUser();
  if (user.role !== "ADMIN") throw new AuthError();
  return user;
}

/**
 * The tenant filter every call query MUST include.
 * Clients are always pinned to their own clientId regardless of what they ask
 * for; admins may optionally narrow to one client.
 */
export function callScope(
  user: CurrentUser,
  requestedClientId?: string | null,
): Prisma.CallWhereInput {
  if (user.role === "CLIENT") {
    if (!user.clientId) throw new AuthError();
    return { clientId: user.clientId };
  }
  return requestedClientId ? { clientId: requestedClientId } : {};
}
