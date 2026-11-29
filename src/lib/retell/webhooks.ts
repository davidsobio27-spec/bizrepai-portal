import "server-only";
import { appOrigin } from "@/lib/request";
import { getRetellClient } from "@/lib/retell/client";
import { prisma } from "@/lib/prisma";

export const WEBHOOK_PATH = "/api/webhooks/retell";
export const WEBHOOK_EVENTS = ["call_started", "call_ended", "call_analyzed"] as const;

export async function webhookUrl(): Promise<string> {
  return `${await appOrigin()}${WEBHOOK_PATH}`;
}

/** Retell only delivers to publicly reachable HTTPS URLs. */
export function isPublicHttps(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return !["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}

export type BindResult = {
  webhookUrl: string;
  updated: number;
  skipped: boolean;
  errors: string[];
};

/**
 * Point each agent's webhook_url at this portal (agent-level webhooks override
 * the account-level one) and publish so live traffic uses it.
 */
export async function bindAgentWebhooks(agentIds: string[]): Promise<BindResult> {
  const url = await webhookUrl();
  if (!agentIds.length) return { webhookUrl: url, updated: 0, skipped: false, errors: [] };
  if (!isPublicHttps(url)) return { webhookUrl: url, updated: 0, skipped: true, errors: [] };

  const client = await getRetellClient();
  if (!client) return { webhookUrl: url, updated: 0, skipped: false, errors: ["Retell is not connected"] };

  const errors: string[] = [];
  let updated = 0;
  for (const agentId of agentIds) {
    try {
      const agent = await client.agent.update(agentId, {
        webhook_url: url,
        webhook_events: [...WEBHOOK_EVENTS],
      });
      try {
        await client.agent.publish(agentId, { version: agent.version });
      } catch (publishError) {
        // Some agents are already published / auto-publish; the draft update still applies.
        console.warn("Retell agent publish skipped", agentId, publishError);
      }
      await prisma.agentMapping.updateMany({
        where: { retellAgentId: agentId },
        data: { webhookBound: true },
      });
      updated++;
    } catch (error) {
      errors.push(`${agentId}: ${error instanceof Error ? error.message : "update failed"}`);
    }
  }
  return { webhookUrl: url, updated, skipped: false, errors };
}

/** Clear webhook_url on agents that currently point at this portal. */
export async function unbindAgentWebhooks(agentIds: string[], apiKey?: string): Promise<void> {
  if (!agentIds.length) return;
  const url = await webhookUrl();
  const client = await getRetellClient(apiKey);
  if (!client) return;
  for (const agentId of agentIds) {
    try {
      const agent = await client.agent.retrieve(agentId);
      if (agent.webhook_url !== url) continue;
      const updated = await client.agent.update(agentId, { webhook_url: null });
      try {
        await client.agent.publish(agentId, { version: updated.version });
      } catch {
        // best effort
      }
    } catch (error) {
      console.warn("Retell webhook unbind failed", agentId, error);
    }
  }
}
