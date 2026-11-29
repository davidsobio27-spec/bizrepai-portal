"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AGENCY_ID } from "@/lib/agency";
import { createSession, destroySession } from "@/lib/auth/session";
import { fakeVerify, hashPassword, verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, recordAttempt } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { safeEqual } from "@/lib/crypto";
import { firstError, passwordSchema, usernameSchema } from "@/lib/validation";

export type FormState = { error?: string; fields?: Record<string, string> };

const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Enter your username").max(64),
  password: z.string().min(1, "Enter your password").max(128),
  remember: z.boolean(),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    username: formData.get("username") ?? "",
    password: formData.get("password") ?? "",
    remember: formData.get("remember") === "on",
  });
  const fields = { username: String(formData.get("username") ?? "") };
  if (!parsed.success) return { error: firstError(parsed.error), fields };

  const { username, password, remember } = parsed.data;
  const ip = await clientIp();
  const throttled = await checkRateLimit("login", ip, username);
  if (throttled) return { error: throttled, fields };

  const user = await prisma.user.findUnique({
    where: { username },
    include: { client: { select: { status: true } } },
  });
  const ok = user ? await verifyPassword(password, user.passwordHash) : await fakeVerify(password);

  if (!user || !ok) {
    await recordAttempt("login", ip, username, false);
    return { error: "Incorrect username or password.", fields };
  }
  if (user.role === "CLIENT" && user.client?.status !== "ACTIVE") {
    return { error: "This account is paused. Contact your provider.", fields };
  }

  await recordAttempt("login", ip, username, true);
  await createSession(user.id, remember);
  redirect("/overview");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

const signupSchema = z
  .object({
    accessCode: z.string().trim().min(1, "Enter the access code").max(200),
    name: z.string().trim().min(1, "Enter your name").max(80),
    username: usernameSchema,
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

/** Create the first admin. Requires SIGNUP_ACCESS_CODE and closes once an admin exists. */
export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const fields = {
    name: String(formData.get("name") ?? ""),
    username: String(formData.get("username") ?? ""),
  };
  const expected = process.env.SIGNUP_ACCESS_CODE?.trim();
  if (!expected) return { error: "Sign-up is disabled (SIGNUP_ACCESS_CODE is not set).", fields };

  const ip = await clientIp();
  const throttled = await checkRateLimit("signup", ip);
  if (throttled) return { error: throttled, fields };

  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error), fields };

  if (!safeEqual(parsed.data.accessCode, expected)) {
    await recordAttempt("signup", ip, undefined, false);
    return { error: "That access code is not valid.", fields };
  }

  if ((await prisma.user.count({ where: { role: "ADMIN" } })) > 0) {
    return { error: "An admin account already exists. Sign in instead.", fields };
  }
  if (await prisma.user.findUnique({ where: { username: parsed.data.username } })) {
    return { error: "That username is taken.", fields };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.$transaction(async (tx) => {
    await tx.agency.upsert({ where: { id: AGENCY_ID }, create: { id: AGENCY_ID }, update: {} });
    return tx.user.create({
      data: {
        name: parsed.data.name,
        username: parsed.data.username,
        passwordHash,
        role: "ADMIN",
      },
    });
  });
  await createSession(user.id, true);
  redirect("/overview");
}
