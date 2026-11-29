import { requireAdmin } from "@/lib/auth/guard";
import { getAgency } from "@/lib/agency";
import { prisma } from "@/lib/prisma";
import { listRetellAgents, type RetellAgentOption } from "@/lib/retell/client";
import { timeZoneLabel, timeZoneOptions } from "@/lib/timezone";
import { ClientsView, type ClientCard } from "./clients-view";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  await requireAdmin();
  const agency = await getAgency();

  const [clients, mappings] = await Promise.all([
    prisma.client.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { calls: true } },
        agents: { select: { retellAgentId: true, agentName: true }, orderBy: { agentName: "asc" } },
        users: { select: { username: true }, take: 1 },
      },
    }),
    prisma.agentMapping.findMany({ select: { retellAgentId: true, clientId: true } }),
  ]);

  let agents: RetellAgentOption[] = [];
  let agentsError: string | null = null;
  if (agency.retellApiKey) {
    try {
      agents = await listRetellAgents();
    } catch {
      agentsError = "Couldn't load agents from Retell right now.";
    }
  }
  // Keep mapped agents visible even if Retell didn't return them.
  const known = new Set(agents.map((a) => a.agentId));
  for (const c of clients) {
    for (const a of c.agents) {
      if (!known.has(a.retellAgentId)) agents.push({ agentId: a.retellAgentId, agentName: a.agentName });
    }
  }

  const cards: ClientCard[] = clients.map((c) => ({
    id: c.id,
    businessName: c.businessName,
    status: c.status,
    notes: c.notes ?? "",
    timezone: c.timezone,
    timezoneLabel: timeZoneLabel(c.timezone ?? agency.defaultTimezone) + (c.timezone ? "" : " (default)"),
    callCount: c._count.calls,
    agents: c.agents.map((a) => ({ agentId: a.retellAgentId, agentName: a.agentName })),
    username: c.users[0]?.username ?? null,
  }));

  return (
    <ClientsView
      clients={cards}
      agents={agents}
      agentOwners={Object.fromEntries(mappings.map((m) => [m.retellAgentId, m.clientId]))}
      retellConnected={Boolean(agency.retellApiKey)}
      agentsError={agentsError}
      timeZones={timeZoneOptions(clients.map((c) => c.timezone))}
    />
  );
}
