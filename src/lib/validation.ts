import { z } from "zod";
import { HEX_COLOR } from "@/lib/brand";
import { normalizeTimeZone } from "@/lib/timezone";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9._-]{2,31}$/,
    "Username must be 3–32 characters: letters, numbers, dot, dash or underscore",
  );

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long");

export const timezoneSchema = z
  .string()
  .trim()
  .refine((v) => normalizeTimeZone(v) !== null, "Unknown timezone")
  .transform((v) => normalizeTimeZone(v)!);

export const optionalTimezoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null;
    const tz = normalizeTimeZone(v);
    if (!tz) {
      ctx.addIssue({ code: "custom", message: "Unknown timezone" });
      return z.NEVER;
    }
    return tz;
  });

export const hexColorSchema = z.string().trim().regex(HEX_COLOR, "Use a hex colour like #7c5cff");

export const cuidSchema = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input";
}
