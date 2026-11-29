"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertAdmin } from "@/lib/auth/guard";
import { cuidSchema } from "@/lib/validation";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const revenueSchema = z.object({
  callId: cuidSchema,
  revenue: z
    .string()
    .trim()
    .transform((v) => v.replace(/[$,\s]/g, ""))
    .refine((v) => v === "" || /^\d{1,10}(\.\d{1,2})?$/.test(v), "Enter an amount like 149.00"),
});

/** Admin-only: set or clear the attributed revenue for a call. */
export async function updateRevenueAction(input: { callId: string; revenue: string }): Promise<ActionResult> {
  try {
    await assertAdmin();
  } catch {
    return { ok: false, error: "Only admins can edit revenue." };
  }
  const parsed = revenueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid amount" };

  const { callId, revenue } = parsed.data;
  const updated = await prisma.call.updateMany({
    where: { id: callId },
    data: { revenue: revenue === "" ? null : revenue },
  });
  if (updated.count === 0) return { ok: false, error: "Call not found." };
  revalidatePath(`/calls/${callId}`);
  revalidatePath("/calls");
  return { ok: true, message: revenue === "" ? "Revenue cleared" : "Revenue saved" };
}
