import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function errorCode(error: unknown): string {
  const e = error as { code?: string; name?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code ?? e?.name ?? "UNKNOWN";
}

const HINTS: Record<string, string> = {
  NO_DATABASE_URL: "Set DATABASE_URL in your host's environment variables, then redeploy.",
  LOCALHOST_DATABASE_URL: "DATABASE_URL points at localhost. Use a hosted Postgres (e.g. Neon) instead.",
  P2021: "Tables are missing. Run `npx prisma migrate deploy` against this database.",
  ECONNREFUSED: "The database refused the connection. Check the host/port in DATABASE_URL.",
  ENOTFOUND: "The database host in DATABASE_URL can't be found. Check for typos.",
  "28P01": "The database rejected the username/password in DATABASE_URL.",
};

/**
 * Deployment self-check. Reports which settings are present and whether the
 * database is reachable — never the values themselves.
 */
export async function GET() {
  const url = process.env.DATABASE_URL ?? "";
  const env = {
    DATABASE_URL: Boolean(url),
    ENCRYPTION_KEY: (process.env.ENCRYPTION_KEY ?? "").length >= 32,
    SIGNUP_ACCESS_CODE: Boolean(process.env.SIGNUP_ACCESS_CODE?.trim()),
    CRON_SECRET: Boolean(process.env.CRON_SECRET),
    APP_URL: Boolean(process.env.APP_URL),
  };

  let database: { ok: boolean; code?: string; hint?: string };
  if (!url) {
    database = { ok: false, code: "NO_DATABASE_URL" };
  } else if (/@(localhost|127\.0\.0\.1)[:/]/.test(url) && process.env.NODE_ENV === "production") {
    database = { ok: false, code: "LOCALHOST_DATABASE_URL" };
  } else {
    try {
      await prisma.agency.count();
      database = { ok: true };
    } catch (error) {
      database = { ok: false, code: errorCode(error) };
    }
  }
  if (!database.ok && database.code) database.hint = HINTS[database.code];

  const ok = database.ok && env.ENCRYPTION_KEY;
  return Response.json({ ok, env, database }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
