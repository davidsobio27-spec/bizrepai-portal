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
  const [brand, adminCount] = await Promise.all([
    getBranding(),
    prisma.user.count({ where: { role: "ADMIN" } }).catch(() => 1),
  ]);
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
      <LoginForm />
    </AuthCard>
  );
}
