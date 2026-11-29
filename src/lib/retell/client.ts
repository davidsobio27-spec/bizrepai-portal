import "server-only";
import Retell from "retell-sdk";
import { getAgency } from "@/lib/agency";
import { decryptSecret } from "@/lib/crypto";

export async function getRetellApiKey(): Promise<string | null> {
  const agency = await getAgency();
  if (!agency.retellApiKey) return null;
  try {
    return decryptSecret(agency.retellApiKey);
  } catch {
    console.error("Could not decrypt the Retell API key — was ENCRYPTION_KEY changed?");
    return null;
  }
}

export async function getRetellClient(apiKey?: string): Promise<Retell | null> {
  const key = apiKey ?? (await getRetellApiKey());
  return key ? new Retell({ apiKey: key }) : null;
}

export type RetellAgentOption = { agentId: string; agentName: string };

/** All voice agents on the Retell account (POST /v2/list-agents, paginated). */
export async function listRetellAgents(apiKey?: string): Promise<RetellAgentOption[]> {
  const client = await getRetellClient(apiKey);
  if (!client) return [];

  const seen = new Map<string, RetellAgentOption>();
  let paginationKey: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = await client.agent.list({
      filter_criteria: { channel: { op: "eq", type: "string", value: "voice" } },
      limit: 100,
      ...(paginationKey ? { pagination_key: paginationKey } : {}),
    });
    for (const agent of res.items ?? []) {
      seen.set(agent.agent_id, {
        agentId: agent.agent_id,
        agentName: agent.agent_name || "Untitled agent",
      });
    }
    paginationKey = res.pagination_key ?? undefined;
    if (!res.has_more || !paginationKey) break;
  }
  return [...seen.values()].sort((a, b) => a.agentName.localeCompare(b.agentName));
}

/** Validate a key by listing agents with it. */
export async function validateRetellApiKey(
  apiKey: string,
): Promise<{ ok: true; agentCount: number } | { ok: false; error: string }> {
  try {
    const agents = await listRetellAgents(apiKey);
    return { ok: true, agentCount: agents.length };
  } catch (error) {
    const status = (error as { status?: number }).status;
    return {
      ok: false,
      error:
        status === 401 || status === 403
          ? "Retell rejected this API key."
          : "Could not reach Retell. Check the key and try again.",
    };
  }
}
