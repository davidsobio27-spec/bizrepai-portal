export const DEFAULT_BRAND_NAME = "BizRepAi";
export const DEFAULT_PRIMARY_COLOR = "#7c5cff";
export const DEFAULT_LOGO_URL = "/brand/logo.svg";

export type Branding = {
  brandName: string;
  primaryColor: string;
  logoUrl: string;
};

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function resolveLogoUrl(logoUrl: string | null | undefined): string {
  return logoUrl?.trim() || DEFAULT_LOGO_URL;
}

/** Pick black or white text for a background hex colour. */
export function readableTextOn(hex: string): string {
  if (!HEX_COLOR.test(hex)) return "#ffffff";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0a0a0b" : "#ffffff";
}
