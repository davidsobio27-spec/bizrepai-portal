"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, Bell, PhoneCall, PhoneMissed, Voicemail } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  callId: string;
  kind: "new" | "unsuccessful" | "transferred" | "voicemail";
  title: string;
  detail: string;
  at: string;
  unread: boolean;
};

const ICONS = {
  new: { icon: PhoneCall, className: "text-info" },
  unsuccessful: { icon: PhoneMissed, className: "text-destructive" },
  transferred: { icon: ArrowRightLeft, className: "text-warning" },
  voicemail: { icon: Voicemail, className: "text-muted-foreground" },
};

function timeAgo(iso: string) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function NotificationBell() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { items: Item[]; unread: number };
      setItems(data.items);
      setUnread(data.unread);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const onOpenChange = (open: boolean) => {
    if (!open || unread === 0) return;
    setUnread(0);
    void fetch("/api/notifications", { method: "POST" });
  };

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          className="relative rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={unread ? `Notifications (${unread} unread)` : "Notifications"}
        >
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold leading-4 text-brand-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="border-b px-4 py-3 text-sm font-medium">Notifications</div>
        <div className="max-h-96 overflow-y-auto">
          {error ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Couldn&apos;t load notifications.
            </p>
          ) : items === null ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-md bg-secondary" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No activity in the last 7 days.
            </p>
          ) : (
            items.map((item) => {
              const { icon: Icon, className } = ICONS[item.kind];
              return (
                <Link
                  key={item.id}
                  href={`/calls/${item.callId}`}
                  className="flex gap-3 border-b px-4 py-3 last:border-0 hover:bg-secondary/60"
                >
                  <Icon className={cn("mt-0.5 size-4 shrink-0", className)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{item.title}</span>
                      {item.unread ? <span className="size-1.5 rounded-full bg-brand" /> : null}
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">{timeAgo(item.at)}</span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{item.detail}</p>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
