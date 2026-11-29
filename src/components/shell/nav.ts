import { Building2, LayoutDashboard, PhoneCall, Settings, UserRound, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; roles: ("ADMIN" | "CLIENT")[] };

export const NAV_ITEMS: NavItem[] = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard, roles: ["ADMIN", "CLIENT"] },
  { href: "/calls", label: "Calls", icon: PhoneCall, roles: ["ADMIN", "CLIENT"] },
  { href: "/clients", label: "Clients", icon: Building2, roles: ["ADMIN"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["ADMIN"] },
  { href: "/account", label: "Account", icon: UserRound, roles: ["CLIENT"] },
];

const TITLES: [string, string][] = [
  ["/calls/", "Call details"],
  ["/calls", "Calls"],
  ["/clients", "Clients"],
  ["/settings", "Settings"],
  ["/account", "Account"],
  ["/overview", "Overview"],
];

export function titleFor(pathname: string): string {
  return TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "Overview";
}
