import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";
import { getBranding } from "@/lib/agency";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Create admin account" };

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/overview");
  const [brand, adminCount] = await Promise.all([
    getBranding(),
    prisma.user.count({ where: { role: "ADMIN" } }),
  ]);
  const enabled = Boolean(process.env.SIGNUP_ACCESS_CODE?.trim());

  return (
    <AuthCard
      brand={brand}
      title="Create your agency"
      subtitle="Set up the admin account for this portal"
      footer={
        <>
          Already set up?{" "}
          <Link href="/login" className="text-foreground underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {adminCount > 0 ? (
        <p className="text-sm text-muted-foreground">
          An admin account already exists for this portal. Sign in instead.
        </p>
      ) : !enabled ? (
        <p className="text-sm text-muted-foreground">
          Sign-up is disabled. Set <code className="font-mono text-foreground">SIGNUP_ACCESS_CODE</code> in
          your environment to enable it.
        </p>
      ) : (
        <SignupForm />
      )}
    </AuthCard>
  );
}
