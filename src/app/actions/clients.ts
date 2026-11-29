"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertAdmin } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { revokeUserSessions } from "@/lib/auth/session";
import { listRetellAgents } from "@/lib/retell/client";
import { syncMappedAgents } from "@/lib/retell/sync";
import { bindAgentWebhooks, unbindAgentWebhooks } from "@/lib/retell/webhooks";
import {
  cuidSchema,
  firstError,
  optionalTimezoneSchema,
  passwordSchema,
  usernameSchema,
} from "@/lib/validation";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function guard(): Promise<ActionResult | null> {
  try {
    await assertAdmin();
    return null;
  } catch {
    return { ok: false, error: "Only admins can manage clients." };
  }
}

const agentIdsSchema = z.array(z.string().trim().min(1).max(128)).max(100);

/** Resolve names for agent ids from Retell (falls back to the id). */
async function agentNames(agentIds: string[]): Promise<Map<string, string>> {
  if (!agentIds.length) return new Map();
  try {
    const agents = await listRetellAgents();
    return new Map(agents.map((a) => [a.agentId, a.agentName]));
  } catch {
    return new Map();
  }
}

/** Bind webhooks and backfill history for newly mapped agents, after responding. */
function afterMapping(agentIds: string[]) {
  if (!agentIds.length) return;
  after(async () => {
    try {
      const bind = await bindAgentWebhooks(agentIds);
      if (bind.errors.length) console.warn("Webhook bind errors", bind.errors);
      await syncMappedAgents({ agentIds, maxPagesPerAgent: 5, deadlineMs: 50_000 });
    } catch (error) {
      console.error("Post-mapping sync failed", error);
    }
  });
}

async function assertAgentsFree(agentIds: string[], clientId?: string): Promise<string | null> {
  if (!agentIds.length) return null;
  const taken = await prisma.agentMapping.findMany({
    where: { retellAgentId: { in: agentIds }, ...(clientId ? { clientId: { not: clientId } } : {}) },
    include: { client: { select: { businessName: true } } },
  });
  if (!taken.length) return null;
  return `${taken[0].agentName} is already assigned to ${taken[0].client.businessName}.`;
}

const createSchema = z.object({
  businessName: z.string().trim().min(1, "Enter a business name").max(120),
  timezone: optionalTimezoneSchema,
  username: usernameSchema,
  password: passwordSchema,
  agentIds: agentIdsSchema,
  notes: z.string().trim().max(2000).optional(),
});

export async function createClientAction(input: z.input<typeof createSchema>): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const data = parsed.data;
  const agentIds = [...new Set(data.agentIds)];

  if (await prisma.user.findUnique({ where: { username: data.username } })) {
    return { ok: false, error: "That username is already taken." };
  }
  const conflict = await assertAgentsFree(agentIds);
  if (conflict) return { ok: false, error: conflict };

  const names = await agentNames(agentIds);
  const passwordHash = await hashPassword(data.password);

  try {
    await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: { businessName: data.businessName, timezone: data.timezone, notes: data.notes || null },
      });
      await tx.user.create({
        data: {
          name: data.businessName,
          username: data.username,
          passwordHash,
          role: "CLIENT",
          clientId: client.id,
        },
      });
      if (agentIds.length) {
        await tx.agentMapping.createMany({
          data: agentIds.map((id) => ({
            retellAgentId: id,
            agentName: names.get(id) ?? id,
            clientId: client.id,
          })),
        });
        // Claim any calls that arrived before the agent was mapped.
        await tx.call.updateMany({
          where: { agentId: { in: agentIds }, clientId: null },
          data: { clientId: client.id },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, error: "That username or agent is already in use." };
    }
    throw error;
  }

  afterMapping(agentIds);
  revalidatePath("/clients");
  return { ok: true, message: `${data.businessName} created` };
}

const updateSchema = z.object({
  clientId: cuidSchema,
  businessName: z.string().trim().min(1, "Enter a business name").max(120),
  timezone: optionalTimezoneSchema,
  notes: z.string().trim().max(2000),
  agentIds: agentIdsSchema,
});

/** Edit details and the agent → client mapping. */
export async function updateClientAction(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { clientId, businessName, timezone, notes } = parsed.data;
  const agentIds = [...new Set(parsed.data.agentIds)];

  const client = await prisma.client.findUnique({ where: { id: clientId }, include: { agents: true } });
  if (!client) return { ok: false, error: "Client not found." };

  const conflict = await assertAgentsFree(agentIds, clientId);
  if (conflict) return { ok: false, error: conflict };

  const current = new Set(client.agents.map((a) => a.retellAgentId));
  const added = agentIds.filter((id) => !current.has(id));
  const removed = [...current].filter((id) => !agentIds.includes(id));
  const names = await agentNames(added);

  await prisma.$transaction(async (tx) => {
    await tx.client.update({
      where: { id: clientId },
      data: { businessName, timezone, notes: notes || null },
    });
    if (removed.length) {
      await tx.agentMapping.deleteMany({ where: { clientId, retellAgentId: { in: removed } } });
    }
    if (added.length) {
      await tx.agentMapping.createMany({
        data: added.map((id) => ({ retellAgentId: id, agentName: names.get(id) ?? id, clientId })),
      });
      await tx.call.updateMany({
        where: { agentId: { in: added }, clientId: null },
        data: { clientId },
      });
    }
  });

  if (removed.length) after(() => unbindAgentWebhooks(removed));
  afterMapping(added);
  revalidatePath("/clients");
  return { ok: true, message: "Client updated" };
}

const resetSchema = z.object({ clientId: cuidSchema, password: passwordSchema });

export async function resetClientPasswordAction(input: z.input<typeof resetSchema>): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const user = await prisma.user.findFirst({ where: { clientId: parsed.data.clientId, role: "CLIENT" } });
  if (!user) return { ok: false, error: "This client has no login." };
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.password) },
  });
  await revokeUserSessions(user.id);
  return { ok: true, message: "Password reset — the client has been signed out" };
}

const statusSchema = z.object({ clientId: cuidSchema, status: z.enum(["ACTIVE", "PAUSED"]) });

export async function setClientStatusAction(input: z.input<typeof statusSchema>): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const client = await prisma.client.update({
    where: { id: parsed.data.clientId },
    data: { status: parsed.data.status },
    include: { users: { select: { id: true } } },
  });
  if (parsed.data.status === "PAUSED") {
    await prisma.session.deleteMany({ where: { userId: { in: client.users.map((u) => u.id) } } });
  }
  revalidatePath("/clients");
  return { ok: true, message: parsed.data.status === "PAUSED" ? "Client paused" : "Client resumed" };
}

const deleteSchema = z.object({ clientId: cuidSchema });

/** Deletes the client, its login, agent mappings and its call history. */
export async function deleteClientAction(input: z.input<typeof deleteSchema>): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const client = await prisma.client.findUnique({
    where: { id: parsed.data.clientId },
    include: { agents: { select: { retellAgentId: true } } },
  });
  if (!client) return { ok: false, error: "Client not found." };

  await prisma.$transaction([
    prisma.call.deleteMany({ where: { clientId: client.id } }),
    prisma.client.delete({ where: { id: client.id } }),
  ]);
  const agentIds = client.agents.map((a) => a.retellAgentId);
  if (agentIds.length) after(() => unbindAgentWebhooks(agentIds));
  revalidatePath("/clients");
  revalidatePath("/overview");
  return { ok: true, message: `${client.businessName} deleted` };
}
