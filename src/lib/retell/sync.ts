import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AGENCY_ID } from "@/lib/agency";
import { getRetellClient } from "@/lib/retell/client";
import { deriveCallColumns, mergeRetellCall, type RetellCallLike } from "@/lib/retell/normalize";

/**
 * Idempotent upsert keyed on retellCallId. Safe to call repeatedly with the
 * same or out-of-order events (call_started / call_ended / call_analyzed).
 */
export async function upsertCallFromRetell(incoming: RetellCallLike) {
  if (!incoming?.call_id || !incoming.agent_id) return null;

  const [existing, mapping] = await Promise.all([
    prisma.call.findUnique({
      where: { retellCallId: incoming.call_id },
      select: { raw: true, clientId: true, analyzedAt: true },
    }),
    prisma.agentMapping.findUnique({ where: { retellAgentId: incoming.agent_id } }),
  ]);

  const merged = mergeRetellCall(existing?.raw as unknown as RetellCallLike | null, incoming);
  const { analyzed, ...cols } = deriveCallColumns(merged);
  const data = {
    ...cols,
    agentName: cols.agentName ?? mapping?.agentName ?? null,
    clientId: mapping?.clientId ?? existing?.clientId ?? null,
    transcript: cols.transcript
      ? (cols.transcript as unknown as Prisma.InputJsonValue)
      : Prisma.DbNull,
    analyzedAt: analyzed ? (existing?.analyzedAt ?? new Date()) : null,
    raw: merged as Prisma.InputJsonValue,
  };

  try {
    return await prisma.call.upsert({
      where: { retellCallId: incoming.call_id },
      create: { retellCallId: incoming.call_id, ...data },
      update: data,
    });
  } catch (error) {
    // Two webhooks racing on create: retry once as an update.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return prisma.call.update({ where: { retellCallId: incoming.call_id }, data });
    }
    throw error;
  }
}

type SyncResult = { agents: number; imported: number; updated: number; errors: string[] };

/**
 * Import calls for mapped agents. The v3 list endpoint omits transcripts and
 * recordings, so new or unanalysed calls are fetched in full via get-call.
 */
export async function syncMappedAgents(options: {
  maxPagesPerAgent: number;
  agentIds?: string[];
  deadlineMs?: number;
}): Promise<SyncResult> {
  const client = await getRetellClient();
  const result: SyncResult = { agents: 0, imported: 0, updated: 0, errors: [] };
  if (!client) {
    result.errors.push("Retell is not connected");
    return result;
  }

  const deadline = Date.now() + (options.deadlineMs ?? 240_000);
  const mappings = await prisma.agentMapping.findMany({
    where: options.agentIds ? { retellAgentId: { in: options.agentIds } } : {},
  });
  result.agents = mappings.length;

  for (const mapping of mappings) {
    let paginationKey: string | undefined;
    try {
      for (let page = 0; page < options.maxPagesPerAgent; page++) {
        if (Date.now() > deadline) break;
        const res = await client.call.list({
          filter_criteria: { agent: [{ agent_id: mapping.retellAgentId }] },
          sort_order: "descending",
          limit: 100,
          ...(paginationKey ? { pagination_key: paginationKey } : {}),
        });
        const items = (res.items ?? []) as unknown as RetellCallLike[];
        const ids = items.map((c) => c.call_id);
        const known = await prisma.call.findMany({
          where: { retellCallId: { in: ids } },
          select: { retellCallId: true, analyzedAt: true, recordingUrl: true },
        });
        const knownById = new Map(known.map((k) => [k.retellCallId, k]));

        for (const item of items) {
          if (Date.now() > deadline) break;
          const prior = knownById.get(item.call_id);
          if (prior?.analyzedAt && prior.recordingUrl) continue; // complete already
          try {
            const detail = (await client.call.retrieve(item.call_id)) as unknown as RetellCallLike;
            await upsertCallFromRetell(detail);
            if (prior) result.updated++;
            else result.imported++;
          } catch (error) {
            result.errors.push(`${item.call_id}: ${error instanceof Error ? error.message : "fetch failed"}`);
          }
        }

        paginationKey = (res as { pagination_key?: string }).pagination_key ?? undefined;
        if (!(res as { has_more?: boolean }).has_more || !paginationKey) break;
      }
      await prisma.agentMapping.update({
        where: { id: mapping.id },
        data: { lastSyncedAt: new Date() },
      });
    } catch (error) {
      result.errors.push(
        `${mapping.agentName}: ${error instanceof Error ? error.message : "list failed"}`,
      );
    }
  }

  await prisma.agency.update({ where: { id: AGENCY_ID }, data: { lastSyncedAt: new Date() } });
  return result;
}
