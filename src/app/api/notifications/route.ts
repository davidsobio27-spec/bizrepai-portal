import { getCurrentUser } from "@/lib/auth/session";
import { getNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { isSameOrigin } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  return Response.json(await getNotifications(user), {
    headers: { "Cache-Control": "no-store" },
  });
}

/** Mark all as read. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  await prisma.user.update({
    where: { id: user.id },
    data: { notificationsSeenAt: new Date() },
  });
  return new Response(null, { status: 204 });
}
