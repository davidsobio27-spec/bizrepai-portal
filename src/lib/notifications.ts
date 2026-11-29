import "server-only";
import { prisma } from "@/lib/prisma";
import { callScope } from "@/lib/auth/guard";
import type { CurrentUser } from "@/lib/auth/session";

export type NotificationItem = {
  id: string;
  callId: string;
  kind: "new" | "unsuccessful" | "transferred" | "voicemail";
  title: string;
  detail: string;
  at: string;
  unread: boolean;
};

const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Recent call events, scoped to what the user can see. */
export async function getNotifications(user: CurrentUser) {
  const since = new Date(Date.now() - WINDOW_MS);
  const calls = await prisma.call.findMany({
    where: { AND: [callScope(user), { createdAt: { gte: since } }] },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      createdAt: true,
      outcome: true,
      agentName: true,
      fromNumber: true,
      client: { select: { businessName: true } },
    },
  });
  const seen = user.notificationsSeenAt?.getTime() ?? 0;

  const items: NotificationItem[] = calls.map((c) => {
    const kind =
      c.outcome === "UNSUCCESSFUL"
        ? "unsuccessful"
        : c.outcome === "TRANSFERRED"
          ? "transferred"
          : c.outcome === "VOICEMAIL"
            ? "voicemail"
            : "new";
    const title =
      kind === "unsuccessful"
        ? "Unsuccessful call"
        : kind === "transferred"
          ? "Call transferred"
          : kind === "voicemail"
            ? "Voicemail"
            : "New call";
    const parts = [c.agentName, user.role === "ADMIN" ? c.client?.businessName : null, c.fromNumber]
      .filter(Boolean)
      .join(" · ");
    return {
      id: c.id,
      callId: c.id,
      kind,
      title,
      detail: parts || "Incoming call",
      at: c.createdAt.toISOString(),
      unread: c.createdAt.getTime() > seen,
    };
  });

  return { items, unread: items.filter((i) => i.unread).length };
}
