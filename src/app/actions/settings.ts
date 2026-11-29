"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AGENCY_ID, getAgency } from "@/lib/agency";
import { assertAdmin, assertUser } from "@/lib/auth/guard";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { revokeUserSessions } from "@/lib/auth/session";
import { DEFAULT_BRAND_NAME, DEFAULT_PRIMARY_COLOR } from "@/lib/brand";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { validateRetellApiKey } from "@/lib/retell/client";
import { bindAgentWebhooks, unbindAgentWebhooks } from "@/lib/retell/webhooks";
import { storeLogo } from "@/lib/storage";
import { firstError, hexColorSchema, passwordSchema, timezoneSchema } from "@/lib/validation";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function adminGuard(): Promise<ActionResult | null> {
  try {
    await assertAdmin();
    return null;
  } catch {
    return { ok: false, error: "Only admins can change settings." };
  }
}

const logoUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === "" || v.startsWith("https://") || /^\/[\w./-]+$/.test(v), "Logo URL must start with https://");

const brandingSchema = z.object({
  brandName: z.string().trim().min(1, "Enter a brand name").max(60),
  primaryColor: hexColorSchema,
  logoUrl: logoUrlSchema,
});

export async function saveBrandingAction(formData: FormData): Promise<ActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = brandingSchema.safeParse({
    brandName: formData.get("brandName") ?? "",
    primaryColor: formData.get("primaryColor") ?? "",
    logoUrl: formData.get("logoUrl") ?? "",
  });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  let logoUrl: string | null = parsed.data.logoUrl || null;
  const file = formData.get("logoFile");
  if (file instanceof File && file.size > 0) {
    try {
      logoUrl = await storeLogo(file);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Upload failed" };
    }
  } else if (formData.get("keepLogo") === "1") {
    logoUrl = (await getAgency()).logoUrl;
  }

  await prisma.agency.update({
    where: { id: AGENCY_ID },
    data: { brandName: parsed.data.brandName, primaryColor: parsed.data.primaryColor.toLowerCase(), logoUrl },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Branding saved" };
}

export async function resetBrandingAction(): Promise<ActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  await getAgency();
  await prisma.agency.update({
    where: { id: AGENCY_ID },
    data: { brandName: DEFAULT_BRAND_NAME, primaryColor: DEFAULT_PRIMARY_COLOR, logoUrl: null },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Branding reset to default" };
}

export async function saveTimezoneAction(input: { timezone: string }): Promise<ActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = timezoneSchema.safeParse(input.timezone);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  await getAgency();
  await prisma.agency.update({ where: { id: AGENCY_ID }, data: { defaultTimezone: parsed.data } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Default timezone saved" };
}

const apiKeySchema = z
  .string()
  .trim()
  .min(10, "That doesn't look like a Retell API key")
  .max(200)
  .regex(/^[\w-]+$/, "That doesn't look like a Retell API key");

export async function connectRetellAction(input: { apiKey: string }): Promise<ActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = apiKeySchema.safeParse(input.apiKey);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const check = await validateRetellApiKey(parsed.data);
  if (!check.ok) return { ok: false, error: check.error };

  await getAgency();
  await prisma.agency.update({
    where: { id: AGENCY_ID },
    data: {
      retellApiKey: encryptSecret(parsed.data),
      retellKeyLast4: parsed.data.slice(-4),
      retellConnectedAt: new Date(),
    },
  });

  // Re-point any already-mapped agents at our webhook.
  const mapped = await prisma.agentMapping.findMany({ select: { retellAgentId: true } });
  let note = "";
  if (mapped.length) {
    const bind = await bindAgentWebhooks(mapped.map((m) => m.retellAgentId));
    note = bind.skipped
      ? " Webhooks are registered automatically once the portal runs on a public HTTPS URL."
      : ` Webhook registered on ${bind.updated} agent${bind.updated === 1 ? "" : "s"}.`;
  }
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: `Connected — found ${check.agentCount} voice agent${check.agentCount === 1 ? "" : "s"}.${note}`,
  };
}

export async function disconnectRetellAction(): Promise<ActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  const agency = await getAgency();
  if (agency.retellApiKey) {
    try {
      const key = decryptSecret(agency.retellApiKey);
      const mapped = await prisma.agentMapping.findMany({ select: { retellAgentId: true } });
      await unbindAgentWebhooks(mapped.map((m) => m.retellAgentId), key);
    } catch (error) {
      console.warn("Could not unbind webhooks on disconnect", error);
    }
  }
  await prisma.agency.update({
    where: { id: AGENCY_ID },
    data: { retellApiKey: null, retellKeyLast4: null, retellConnectedAt: null },
  });
  await prisma.agentMapping.updateMany({ data: { webhookBound: false } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Retell disconnected. Existing calls were kept." };
}

export async function rebindWebhooksAction(): Promise<ActionResult> {
  const denied = await adminGuard();
  if (denied) return denied;
  const mapped = await prisma.agentMapping.findMany({ select: { retellAgentId: true } });
  if (!mapped.length) return { ok: false, error: "Map at least one agent to a client first." };
  const bind = await bindAgentWebhooks(mapped.map((m) => m.retellAgentId));
  if (bind.skipped) {
    return { ok: false, error: `Retell needs a public HTTPS URL. Current webhook URL: ${bind.webhookUrl}` };
  }
  revalidatePath("/settings");
  if (bind.errors.length) return { ok: false, error: `Updated ${bind.updated}; failed: ${bind.errors[0]}` };
  return { ok: true, message: `Webhook registered on ${bind.updated} agent${bind.updated === 1 ? "" : "s"}` };
}

const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password").max(128), next: passwordSchema, confirm: z.string() })
  .refine((v) => v.next === v.confirm, { message: "New passwords don't match", path: ["confirm"] });

export async function changePasswordAction(input: z.input<typeof changePasswordSchema>): Promise<ActionResult> {
  let user;
  try {
    user = await assertUser();
  } catch {
    return { ok: false, error: "Please sign in again." };
  }
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(parsed.data.current, record.passwordHash))) {
    return { ok: false, error: "Current password is incorrect." };
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.next) } });
  await revokeUserSessions(user.id, user.sessionId);
  return { ok: true, message: "Password changed. Other devices were signed out." };
}
