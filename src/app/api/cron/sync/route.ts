import { safeEqual } from "@/lib/crypto";
import { syncMappedAgents } from "@/lib/retell/sync";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Safety net for missed webhooks: Vercel Cron calls this with
 * `Authorization: Bearer ${CRON_SECRET}` and we re-check the newest page of
 * calls for every mapped agent.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(header, `Bearer ${secret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await syncMappedAgents({ maxPagesPerAgent: 1, deadlineMs: 270_000 });
  return Response.json({ ok: true, ...result, errors: result.errors.slice(0, 20) });
}
