import Retell from "retell-sdk";
import { revalidatePath } from "next/cache";
import { getRetellApiKey } from "@/lib/retell/client";
import { upsertCallFromRetell } from "@/lib/retell/sync";
import type { RetellCallLike } from "@/lib/retell/normalize";

export const runtime = "nodejs";

const HANDLED = new Set(["call_started", "call_ended", "call_analyzed"]);
const MAX_BODY = 5 * 1024 * 1024;

/**
 * Retell webhook receiver. Verifies X-Retell-Signature against the raw body
 * with the connected API key, then upserts idempotently on call_id.
 */
export async function POST(request: Request) {
  const apiKey = await getRetellApiKey();
  if (!apiKey) return new Response("Retell not connected", { status: 503 });

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY) return new Response("Payload too large", { status: 413 });

  const signature = request.headers.get("x-retell-signature");
  let valid = false;
  try {
    valid = !!signature && (await Retell.verify(rawBody, apiKey, signature));
  } catch {
    valid = false;
  }
  if (!valid) return new Response("Invalid signature", { status: 401 });

  let payload: { event?: string; call?: RetellCallLike };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  if (payload.event && HANDLED.has(payload.event) && payload.call?.call_id) {
    try {
      await upsertCallFromRetell(payload.call);
      revalidatePath("/overview");
      revalidatePath("/calls");
    } catch (error) {
      console.error("Retell webhook upsert failed", payload.call.call_id, error);
      // Non-2xx makes Retell retry (up to 3 times).
      return new Response("Internal error", { status: 500 });
    }
  }
  return new Response(null, { status: 204 });
}
