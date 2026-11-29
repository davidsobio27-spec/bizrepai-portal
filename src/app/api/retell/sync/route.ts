import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { syncMappedAgents } from "@/lib/retell/sync";
import { isSameOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";
export const maxDuration = 300;

/** "Sync now" backfill (admin only). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new Response("Unauthorized", { status: 401 });

  const result = await syncMappedAgents({ maxPagesPerAgent: 20, deadlineMs: 280_000 });
  revalidatePath("/", "layout");
  return Response.json({ ...result, errors: result.errors.slice(0, 10) });
}
