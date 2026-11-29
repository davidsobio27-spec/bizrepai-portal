import "server-only";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_ACCOUNT = 5; // per IP + username
const MAX_FAILS_PER_IP = 25;

function keys(scope: string, ip: string, username?: string) {
  const ipKey = `${scope}:ip:${sha256(ip).slice(0, 32)}`;
  const userKey = username
    ? `${scope}:u:${sha256(`${ip}|${username.toLowerCase()}`).slice(0, 32)}`
    : null;
  return { ipKey, userKey };
}

/** Returns an error message when the caller is throttled, otherwise null. */
export async function checkRateLimit(
  scope: "login" | "signup",
  ip: string,
  username?: string,
): Promise<string | null> {
  const since = new Date(Date.now() - WINDOW_MS);
  const { ipKey, userKey } = keys(scope, ip, username);
  const [ipFails, userFails] = await Promise.all([
    prisma.loginAttempt.count({ where: { key: ipKey, success: false, createdAt: { gte: since } } }),
    userKey
      ? prisma.loginAttempt.count({ where: { key: userKey, success: false, createdAt: { gte: since } } })
      : Promise.resolve(0),
  ]);
  if (userFails >= MAX_FAILS_PER_ACCOUNT || ipFails >= MAX_FAILS_PER_IP) {
    return "Too many attempts. Please wait 15 minutes and try again.";
  }
  return null;
}

export async function recordAttempt(
  scope: "login" | "signup",
  ip: string,
  username: string | undefined,
  success: boolean,
): Promise<void> {
  const { ipKey, userKey } = keys(scope, ip, username);
  if (success && userKey) {
    // A successful sign-in clears that account's failure streak.
    await prisma.loginAttempt.deleteMany({ where: { key: userKey } });
    return;
  }
  await prisma.loginAttempt.createMany({
    data: [{ key: ipKey, success }, ...(userKey ? [{ key: userKey, success }] : [])],
  });
  // Opportunistic cleanup.
  if (Math.random() < 0.05) {
    void prisma.loginAttempt
      .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } })
      .catch(() => {});
  }
}
