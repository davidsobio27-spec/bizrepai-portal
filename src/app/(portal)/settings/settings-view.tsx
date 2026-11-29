"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { CheckCircle2, Copy, Loader2, PlugZap, RefreshCw, RotateCcw, Unplug, Upload, Webhook } from "lucide-react";
import { toast } from "sonner";
import {
  connectRetellAction,
  disconnectRetellAction,
  rebindWebhooksAction,
  resetBrandingAction,
  saveBrandingAction,
  saveTimezoneAction,
  type ActionResult,
} from "@/app/actions/settings";
import { PasswordInput } from "@/components/auth/password-input";
import { TimeZoneSelect } from "@/components/time-zone-select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { TimeZoneOption } from "@/lib/timezone";

type Props = {
  branding: {
    brandName: string;
    primaryColor: string;
    logoUrl: string;
    logoIsCustom: boolean;
    logoIsInline: boolean;
    defaultLogoUrl: string;
  };
  timezone: string;
  timeZones: TimeZoneOption[];
  retell: {
    connected: boolean;
    keyLast4: string | null;
    connectedAt: string | null;
    lastSyncedAt: string | null;
    webhookUrl: string;
    webhookPublic: boolean;
    mappedAgents: number;
    boundAgents: number;
  };
};

function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult>, onOk?: () => void) =>
    startTransition(async () => {
      try {
        const res = await fn();
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          onOk?.();
          router.refresh();
        } else toast.error(res.error);
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
    });
  return { run, pending };
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-5 md:grid-cols-[260px_1fr] md:gap-8 md:p-6">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function SettingsView(props: Props) {
  return (
    <div className="space-y-6">
      <BrandingSection {...props.branding} />
      <TimezoneSection timezone={props.timezone} timeZones={props.timeZones} />
      <RetellSection {...props.retell} />
    </div>
  );
}

function BrandingSection(b: Props["branding"]) {
  const [brandName, setBrandName] = useState(b.brandName);
  const [color, setColor] = useState(b.primaryColor);
  const [logoUrl, setLogoUrl] = useState(b.logoIsCustom && !b.logoIsInline ? b.logoUrl : "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(b.logoUrl);
  const [cleared, setCleared] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { run, pending } = useAction();
  const reset = useAction();
  const validHex = /^#[0-9a-fA-F]{6}$/.test(color);

  const submit = () => {
    const fd = new FormData();
    fd.set("brandName", brandName);
    fd.set("primaryColor", color);
    fd.set("logoUrl", logoUrl);
    if (file) fd.set("logoFile", file);
    if (!file && !logoUrl && b.logoIsInline && !cleared) fd.set("keepLogo", "1");
    run(() => saveBrandingAction(fd), () => {
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    });
  };

  return (
    <Section title="Branding" description="Applies to the whole portal and the login page, for you and your clients.">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="brandName">Brand name</Label>
          <input id="brandName" className="field max-w-sm" value={brandName} onChange={(e) => setBrandName(e.target.value)} maxLength={60} required />
        </div>

        <div className="space-y-2">
          <Label htmlFor="primaryHex">Primary colour</Label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Pick primary colour"
              value={validHex ? color : "#7c5cff"}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
            />
            <input
              id="primaryHex"
              className="field w-32 font-mono uppercase"
              value={color}
              onChange={(e) => setColor(e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`)}
              maxLength={7}
              aria-invalid={!validHex}
            />
            <span className="h-9 flex-1 rounded-md" style={{ background: validHex ? color : "transparent", maxWidth: 120 }} aria-hidden />
          </div>
          {!validHex ? <p className="text-xs text-red-300">Use a 6-digit hex colour like #7c5cff.</p> : null}
        </div>

        <div className="space-y-2">
          <Label>Logo</Label>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border bg-background">
              <img src={preview} alt="Logo preview" className="size-12 rounded-lg object-contain" />
            </div>
            <div className="flex-1 space-y-2">
              <input
                className="field"
                placeholder="https://example.com/logo.png"
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value);
                  setFile(null);
                  if (e.target.value.startsWith("https://")) setPreview(e.target.value);
                }}
                aria-label="Logo URL"
              />
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f && f.size > 512 * 1024) {
                      toast.error("Logo must be 512 KB or smaller");
                      e.target.value = "";
                      return;
                    }
                    setFile(f);
                    if (f) {
                      setLogoUrl("");
                      setPreview(URL.createObjectURL(f));
                    }
                  }}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  <Upload /> Upload
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLogoUrl("");
                    setFile(null);
                    setCleared(true);
                    setPreview(b.defaultLogoUrl);
                  }}
                >
                  Use default
                </Button>
                {file ? <span className="self-center text-xs text-muted-foreground">{file.name}</span> : null}
              </div>
              <p className="text-xs text-muted-foreground">PNG, JPG, WebP or GIF up to 512 KB, or an https:// URL.</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || !validHex}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Save branding
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={reset.pending}
            onClick={() =>
              reset.run(resetBrandingAction, () => {
                setBrandName("BizRepAi");
                setColor("#7c5cff");
                setLogoUrl("");
                setPreview(b.defaultLogoUrl);
              })
            }
          >
            <RotateCcw /> Use default branding
          </Button>
        </div>
      </form>
    </Section>
  );
}

function TimezoneSection({ timezone, timeZones }: { timezone: string; timeZones: TimeZoneOption[] }) {
  const [value, setValue] = useState(timezone);
  const { run, pending } = useAction();
  return (
    <Section
      title="Default timezone"
      description="Used for “Today” and daily totals when viewing all clients, and for clients without their own timezone."
    >
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveTimezoneAction({ timezone: value }));
        }}
      >
        <TimeZoneSelect value={value} onChange={setValue} options={timeZones} className="field sm:max-w-sm" />
        <Button type="submit" disabled={pending || value === timezone}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Save
        </Button>
      </form>
    </Section>
  );
}

function RetellSection(r: Props["retell"]) {
  const [apiKey, setApiKey] = useState("");
  const connect = useAction();
  const disconnect = useAction();
  const rebind = useAction();
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);

  const syncNow = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/retell/sync", { method: "POST" });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { imported: number; updated: number; agents: number; errors: string[] };
      if (data.errors.length && data.imported + data.updated === 0) {
        toast.error(`Sync failed: ${data.errors[0]}`);
      } else {
        toast.success(
          `Synced ${data.agents} agent${data.agents === 1 ? "" : "s"}: ${data.imported} new, ${data.updated} updated` +
            (data.errors.length ? ` (${data.errors.length} errors)` : ""),
        );
      }
      router.refresh();
    } catch {
      toast.error("Sync failed. Please try again.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Section title="Retell connection" description="Your API key is encrypted at rest and never sent to the browser.">
      {!r.connected ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            connect.run(() => connectRetellAction({ apiKey }), () => setApiKey(""));
          }}
        >
          <Label htmlFor="retellKey">Retell API key</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1">
              <PasswordInput
                id="retellKey"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="key_…"
                autoComplete="off"
                spellCheck={false}
                required
              />
            </div>
            <Button type="submit" disabled={connect.pending || !apiKey.trim()}>
              {connect.pending ? <Loader2 className="size-4 animate-spin" /> : <PlugZap />}
              Validate &amp; connect
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Use the key marked with the webhook badge in Retell → Settings → API Keys, so webhook signatures verify.
          </p>
        </form>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-lg border bg-background p-4 sm:flex-row sm:items-center">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-medium">
                Connected as <span className="font-mono">key_…{r.keyLast4}</span>
              </div>
              <div className="text-muted-foreground">
                since {r.connectedAt}
                {r.lastSyncedAt ? ` · last sync ${r.lastSyncedAt}` : ""}
              </div>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={disconnect.pending}>
                  <Unplug /> Disconnect
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Disconnect Retell?</AlertDialogTitle>
                  <AlertDialogDescription>
                    New calls will stop syncing and the portal&apos;s webhook is removed from your mapped agents.
                    Calls already synced stay in the portal.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => disconnect.run(disconnectRetellAction)}>Disconnect</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Webhook className="size-4" /> Webhook
            </div>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md border bg-background px-3 py-2 font-mono text-xs">{r.webhookUrl}</code>
              <Button
                variant="outline"
                size="icon"
                aria-label="Copy webhook URL"
                onClick={() => {
                  void navigator.clipboard.writeText(r.webhookUrl);
                  toast.success("Copied");
                }}
              >
                <Copy />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {r.webhookPublic
                ? `Registered on ${r.boundAgents} of ${r.mappedAgents} mapped agent${r.mappedAgents === 1 ? "" : "s"} (call_started, call_ended, call_analyzed). Agents are registered automatically when you map them to a client.`
                : "Retell only delivers to public HTTPS URLs, so webhooks are registered once this portal is deployed. Use “Sync now” meanwhile."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={syncNow} disabled={syncing}>
              {syncing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw />}
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
            <Button variant="outline" onClick={() => rebind.run(rebindWebhooksAction)} disabled={rebind.pending || r.mappedAgents === 0}>
              {rebind.pending ? <Loader2 className="size-4 animate-spin" /> : <Webhook />}
              Re-register webhooks
            </Button>
            <Button variant="ghost" asChild>
              <Link href="/clients">Map agents to clients</Link>
            </Button>
          </div>
          {r.mappedAgents === 0 ? (
            <p className="text-sm text-muted-foreground">
              No agents mapped yet. Go to <Link href="/clients" className="text-foreground underline underline-offset-4">Clients</Link>{" "}
              to assign your Retell agents; “Sync now” imports history for mapped agents.
            </p>
          ) : null}
        </div>
      )}
    </Section>
  );
}
