import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { getBranding } from "@/lib/agency";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/overview");
  const brand = await getBranding();
  let adminCount = 1;
  let setupError = false;
  try {
    adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
  } catch (error) {
    console.error("Login page: database unavailable", error);
    setupError = true;
  }
  return (
    <AuthCard
      brand={brand}
      title="Welcome back"
      subtitle="Sign in to your receptionist portal"
      footer={
        adminCount === 0 ? (
          <>
            First time here?{" "}
            <Link href="/signup" className="text-foreground underline-offset-4 hover:underline">
              Create the admin account
            </Link>
          </>
        ) : null
      }
    >
      {setupError ? (
        <div role="alert" className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          The portal can&apos;t reach its database yet. If you run this site, open{" "}
          <code className="font-mono">/api/health</code> to see what&apos;s missing.
        </div>
      ) : null}
      <LoginForm />
    </AuthCard>
  );
}
