"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight, LogOut, Menu, Search, UserRound, X } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { NotificationBell } from "@/components/shell/notification-bell";
import { NAV_ITEMS, titleFor } from "@/components/shell/nav";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Branding } from "@/lib/brand";
import { cn } from "@/lib/utils";

type ShellUser = { name: string; username: string; role: "ADMIN" | "CLIENT"; subtitle: string };

const STORAGE_KEY = "bz-sidebar-collapsed";

export function AppShell({
  brand,
  user,
  children,
}: {
  brand: Branding;
  user: ShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    // Restore after mount so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(localStorage.getItem(STORAGE_KEY) === "1");
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      return !c;
    });
  };

  const items = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const sidebar = (isMobile: boolean) => {
    const narrow = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        <div className={cn("flex h-14 items-center gap-2.5 border-b px-4", narrow && "justify-center px-0")}>
          <img src={brand.logoUrl} alt="" className="size-7 shrink-0 rounded-md object-contain" />
          {!narrow ? <span className="truncate text-sm font-semibold">{brand.brandName}</span> : null}
          {isMobile ? (
            <button
              onClick={() => setMobileOpen(false)}
              className="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Close menu"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <nav className="flex-1 space-y-1 p-2" aria-label="Main">
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={narrow ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex h-9 items-center gap-3 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                  active && "bg-secondary text-foreground",
                  narrow && "justify-center px-0",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-brand")} />
                {!narrow ? <span>{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>
        {!isMobile ? (
          <div className="border-t p-2">
            <button
              onClick={toggle}
              className={cn(
                "flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground",
                narrow && "justify-center px-0",
              )}
              aria-label={narrow ? "Expand sidebar" : "Collapse sidebar"}
            >
              {narrow ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
              {!narrow ? <span>Collapse</span> : null}
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden border-r bg-background transition-[width] duration-200 lg:block",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        {sidebar(false)}
      </aside>

      {/* Mobile drawer */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setMobileOpen(false)}
        aria-hidden
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 border-r bg-background transition-transform duration-300 lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!mobileOpen}
      >
        {sidebar(true)}
      </aside>

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[68px]" : "lg:pl-60")}>
        <TopBar
          title={titleFor(pathname)}
          user={user}
          onMenu={() => setMobileOpen(true)}
        />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

function TopBar({ title, user, onMenu }: { title: string; user: ShellUser; onMenu: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        onClick={onMenu}
        className="-ml-1 rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="size-5" />
      </button>
      <h1 className="truncate text-base font-semibold">{title}</h1>

      <form
        role="search"
        className="ml-auto hidden md:block"
        onSubmit={(e) => {
          e.preventDefault();
          const term = q.trim();
          router.push(term ? `/calls?q=${encodeURIComponent(term)}` : "/calls");
        }}
      >
        <label className="relative block">
          <span className="sr-only">Search calls</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search calls…"
            className="field h-8 w-64 pl-8"
          />
        </label>
      </form>

      <div className="ml-auto flex items-center gap-1 md:ml-0">
        <NotificationBell />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="ml-1 flex size-8 items-center justify-center rounded-full bg-brand text-xs font-semibold text-brand-foreground"
              aria-label="Account menu"
            >
              {initials || <UserRound className="size-4" />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <div className="truncate text-sm font-medium">{user.name}</div>
              <div className="truncate text-xs font-normal text-muted-foreground">
                @{user.username} · {user.subtitle}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/account">
                <UserRound className="size-4" />
                Account
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void logoutAction()}>
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <form action={logoutAction} className="hidden sm:block">
          <button
            type="submit"
            className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </header>
  );
}
