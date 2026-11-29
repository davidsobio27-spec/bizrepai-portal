import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_BRAND_NAME,
  DEFAULT_PRIMARY_COLOR,
  HEX_COLOR,
  resolveLogoUrl,
  type Branding,
} from "@/lib/brand";
import { resolveTimeZone } from "@/lib/timezone";

export const AGENCY_ID = "agency";

/** The single agency row for this deployment (created on first access). */
export const getAgency = cache(async () => {
  const existing = await prisma.agency.findUnique({ where: { id: AGENCY_ID } });
  if (existing) return existing;
  return prisma.agency.upsert({
    where: { id: AGENCY_ID },
    create: { id: AGENCY_ID },
    update: {},
  });
});

/** Branding that is safe to send to any visitor (including the login page). */
export const getBranding = cache(async (): Promise<Branding> => {
  try {
    const agency = await getAgency();
    return {
      brandName: agency.brandName || DEFAULT_BRAND_NAME,
      primaryColor: HEX_COLOR.test(agency.primaryColor)
        ? agency.primaryColor
        : DEFAULT_PRIMARY_COLOR,
      logoUrl: resolveLogoUrl(agency.logoUrl),
    };
  } catch {
    // DB not reachable yet (e.g. first deploy before migrations) — fall back.
    return {
      brandName: DEFAULT_BRAND_NAME,
      primaryColor: DEFAULT_PRIMARY_COLOR,
      logoUrl: resolveLogoUrl(null),
    };
  }
});

export async function agencyTimezone(): Promise<string> {
  const agency = await getAgency();
  return resolveTimeZone(agency.defaultTimezone);
}
