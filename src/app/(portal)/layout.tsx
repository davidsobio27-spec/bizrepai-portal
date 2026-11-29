import { AppShell } from "@/components/shell/app-shell";
import { getBranding } from "@/lib/agency";
import { requireUser } from "@/lib/auth/guard";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [user, brand] = await Promise.all([requireUser(), getBranding()]);
  return (
    <AppShell
      brand={brand}
      user={{
        name: user.name,
        username: user.username,
        role: user.role,
        subtitle: user.role === "ADMIN" ? "Admin" : (user.client?.businessName ?? "Client"),
      }}
    >
      {children}
    </AppShell>
  );
}
