import { getAgency } from "@/lib/agency";
import { requireAdmin } from "@/lib/auth/guard";
import { DEFAULT_LOGO_URL, resolveLogoUrl } from "@/lib/brand";
import { prisma } from "@/lib/prisma";
import { isPublicHttps, webhookUrl } from "@/lib/retell/webhooks";
import { formatDateTime, timeZoneOptions } from "@/lib/timezone";
import { SettingsView } from "./settings-view";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const agency = await getAgency();
  const [mapped, bound, url] = await Promise.all([
    prisma.agentMapping.count(),
    prisma.agentMapping.count({ where: { webhookBound: true } }),
    webhookUrl(),
  ]);

  return (
    <SettingsView
      branding={{
        brandName: agency.brandName,
        primaryColor: agency.primaryColor,
        logoUrl: resolveLogoUrl(agency.logoUrl),
        logoIsCustom: Boolean(agency.logoUrl),
        logoIsInline: Boolean(agency.logoUrl?.startsWith("data:")),
        defaultLogoUrl: DEFAULT_LOGO_URL,
      }}
      timezone={agency.defaultTimezone}
      timeZones={timeZoneOptions([agency.defaultTimezone])}
      retell={{
        connected: Boolean(agency.retellApiKey),
        keyLast4: agency.retellKeyLast4,
        connectedAt: agency.retellConnectedAt
          ? formatDateTime(agency.retellConnectedAt, agency.defaultTimezone)
          : null,
        lastSyncedAt: agency.lastSyncedAt ? formatDateTime(agency.lastSyncedAt, agency.defaultTimezone) : null,
        webhookUrl: url,
        webhookPublic: isPublicHttps(url),
        mappedAgents: mapped,
        boundAgents: bound,
      }}
    />
  );
}
