"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Bot, Building2, Clock, KeyRound, Loader2, Pause, Pencil, Phone, Play, Plus, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import {
  createClientAction,
  deleteClientAction,
  resetClientPasswordAction,
  setClientStatusAction,
  updateClientAction,
  type ActionResult,
} from "@/app/actions/clients";
import { PasswordInput } from "@/components/auth/password-input";
import { EmptyState } from "@/components/dashboard/empty-state";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { TimeZoneOption } from "@/lib/timezone";
import { cn, formatNumber } from "@/lib/utils";

export type ClientCard = {
  id: string;
  businessName: string;
  status: "ACTIVE" | "PAUSED";
  notes: string;
  timezone: string | null;
  timezoneLabel: string;
  callCount: number;
  agents: { agentId: string; agentName: string }[];
  username: string | null;
};
type Agent = { agentId: string; agentName: string };

type Props = {
  clients: ClientCard[];
  agents: Agent[];
  agentOwners: Record<string, string>;
  retellConnected: boolean;
  agentsError: string | null;
  timeZones: TimeZoneOption[];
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

export function ClientsView(props: Props) {
  const [editing, setEditing] = useState<ClientCard | null>(null);
  const [resetting, setResetting] = useState<ClientCard | null>(null);
  const [deleting, setDeleting] = useState<ClientCard | null>(null);
  const clientNames = Object.fromEntries(props.clients.map((c) => [c.id, c.businessName]));

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[380px_1fr]">
      <NewClientForm {...props} clientNames={clientNames} />

      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Clients</h2>
          <span className="text-sm text-muted-foreground">{props.clients.length} total</span>
        </div>
        {props.clients.length === 0 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState icon={Building2} title="No clients yet" description="Create your first client with the form." />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {props.clients.map((client) => (
              <ClientCardView
                key={client.id}
                client={client}
                onEdit={() => setEditing(client)}
                onReset={() => setResetting(client)}
                onDelete={() => setDeleting(client)}
              />
            ))}
          </div>
        )}
      </section>

      {editing ? (
        <EditClientDialog
          client={editing}
          {...props}
          clientNames={clientNames}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {resetting ? <ResetPasswordDialog client={resetting} onClose={() => setResetting(null)} /> : null}
      {deleting ? <DeleteDialog client={deleting} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}

function AgentPicker({
  agents,
  selected,
  onChange,
  agentOwners,
  clientNames,
  currentClientId,
  retellConnected,
  agentsError,
}: {
  agents: Agent[];
  selected: string[];
  onChange: (ids: string[]) => void;
  agentOwners: Record<string, string>;
  clientNames: Record<string, string>;
  currentClientId?: string;
  retellConnected: boolean;
  agentsError: string | null;
}) {
  if (!retellConnected) {
    return (
      <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        <Link href="/settings" className="text-foreground underline underline-offset-4">Connect Retell</Link> to map agents.
      </p>
    );
  }
  if (agentsError) return <p className="text-sm text-red-300">{agentsError}</p>;
  if (agents.length === 0) return <p className="text-sm text-muted-foreground">No voice agents found in Retell.</p>;

  return (
    <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
      {agents.map((agent) => {
        const owner = agentOwners[agent.agentId];
        const takenElsewhere = owner && owner !== currentClientId;
        const checked = selected.includes(agent.agentId);
        return (
          <label
            key={agent.agentId}
            className={cn(
              "flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-secondary/60",
              takenElsewhere && "cursor-not-allowed opacity-50",
            )}
          >
            <input
              type="checkbox"
              className="size-4 accent-[var(--brand)]"
              checked={checked}
              disabled={!!takenElsewhere}
              onChange={(e) =>
                onChange(e.target.checked ? [...selected, agent.agentId] : selected.filter((id) => id !== agent.agentId))
              }
            />
            <span className="min-w-0 flex-1 truncate">{agent.agentName}</span>
            {takenElsewhere ? (
              <span className="shrink-0 text-xs text-muted-foreground">{clientNames[owner] ?? "Assigned"}</span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}

function NewClientForm(props: Props & { clientNames: Record<string, string> }) {
  const [businessName, setBusinessName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const { run, pending } = useAction();

  const reset = () => {
    setBusinessName("");
    setTimezone("");
    setUsername("");
    setPassword("");
    setAgentIds([]);
  };

  return (
    <form
      className="h-fit space-y-4 rounded-xl border bg-card p-5 xl:sticky xl:top-20"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createClientAction({ businessName, timezone, username, password, agentIds }), reset);
      }}
    >
      <div>
        <h2 className="text-base font-semibold">New client</h2>
        <p className="text-sm text-muted-foreground">Creates the business and its portal login.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="nc-name">Business name</Label>
        <input id="nc-name" className="field" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required maxLength={120} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="nc-tz">Timezone</Label>
        <TimeZoneSelect
          id="nc-tz"
          value={timezone}
          onChange={setTimezone}
          options={props.timeZones}
          inheritLabel="Use agency default"
          className="field"
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="nc-user">Client username</Label>
          <input
            id="nc-user"
            className="field"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            autoComplete="off"
            autoCapitalize="none"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="nc-pass">Client password</Label>
          <PasswordInput id="nc-pass" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Retell agents</Label>
        <AgentPicker
          agents={props.agents}
          selected={agentIds}
          onChange={setAgentIds}
          agentOwners={props.agentOwners}
          clientNames={props.clientNames}
          retellConnected={props.retellConnected}
          agentsError={props.agentsError}
        />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        Create client
      </Button>
    </form>
  );
}

function ClientCardView({
  client,
  onEdit,
  onReset,
  onDelete,
}: {
  client: ClientCard;
  onEdit: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const { run, pending } = useAction();
  const paused = client.status === "PAUSED";
  return (
    <article className={cn("flex flex-col rounded-xl border bg-card", paused && "opacity-80")}>
      <Link href={`/overview?client=${client.id}`} className="block flex-1 rounded-t-xl p-5 hover:bg-secondary/30">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold">{client.businessName}</h3>
          <span
            className={cn(
              "shrink-0 rounded-full border px-2 py-0.5 text-xs",
              paused ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
            )}
          >
            {paused ? "Paused" : "Active"}
          </span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Stat icon={Phone} label="Calls" value={formatNumber(client.callCount)} />
          <Stat icon={Bot} label="Agents" value={String(client.agents.length)} />
          <Stat icon={UserRound} label="Login" value={client.username ? `@${client.username}` : "—"} />
          <Stat icon={Clock} label="Timezone" value={client.timezoneLabel} />
        </dl>
      </Link>
      <div className="flex flex-wrap gap-1 border-t p-2">
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil /> Edit agents
        </Button>
        <Button variant="ghost" size="sm" onClick={onReset} disabled={!client.username}>
          <KeyRound /> Reset password
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => run(() => setClientStatusAction({ clientId: client.id, status: paused ? "ACTIVE" : "PAUSED" }))}
        >
          {paused ? <Play /> : <Pause />} {paused ? "Resume" : "Pause"}
        </Button>
        <Button variant="ghost" size="sm" className="ml-auto text-red-300 hover:text-red-200" onClick={onDelete}>
          <Trash2 /> Delete
        </Button>
      </div>
    </article>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Phone; label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </dt>
      <dd className="mt-0.5 truncate">{value}</dd>
    </div>
  );
}

function EditClientDialog({
  client,
  onClose,
  ...props
}: Props & { client: ClientCard; clientNames: Record<string, string>; onClose: () => void }) {
  const [businessName, setBusinessName] = useState(client.businessName);
  const [timezone, setTimezone] = useState(client.timezone ?? "");
  const [notes, setNotes] = useState(client.notes);
  const [agentIds, setAgentIds] = useState(client.agents.map((a) => a.agentId));
  const { run, pending } = useAction();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {client.businessName}</DialogTitle>
          <DialogDescription>Update details and which Retell agents belong to this client.</DialogDescription>
        </DialogHeader>
        <form
          id="edit-client"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateClientAction({ clientId: client.id, businessName, timezone, notes, agentIds }), onClose);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="ec-name">Business name</Label>
            <input id="ec-name" className="field" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ec-tz">Timezone</Label>
            <TimeZoneSelect id="ec-tz" value={timezone} onChange={setTimezone} options={props.timeZones} inheritLabel="Use agency default" className="field" />
          </div>
          <div className="space-y-2">
            <Label>Retell agents</Label>
            <AgentPicker
              agents={props.agents}
              selected={agentIds}
              onChange={setAgentIds}
              agentOwners={props.agentOwners}
              clientNames={props.clientNames}
              currentClientId={client.id}
              retellConnected={props.retellConnected}
              agentsError={props.agentsError}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ec-notes">Notes</Label>
            <textarea
              id="ec-notes"
              className="field h-auto min-h-20 py-2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              placeholder="Internal notes (not visible to the client)"
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-client" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ client, onClose }: { client: ClientCard; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const { run, pending } = useAction();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            Set a new password for @{client.username}. They&apos;ll be signed out everywhere.
          </DialogDescription>
        </DialogHeader>
        <form
          id="reset-pass"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => resetClientPasswordAction({ clientId: client.id, password }), onClose);
          }}
          className="space-y-2"
        >
          <Label htmlFor="rp-pass">New password</Label>
          <PasswordInput id="rp-pass" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete="new-password" required />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="reset-pass" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Reset password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ client, onClose }: { client: ClientCard; onClose: () => void }) {
  const { run, pending } = useAction();
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {client.businessName}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the client, their login, their agent mappings and all{" "}
            {formatNumber(client.callCount)} synced calls. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              run(() => deleteClientAction({ clientId: client.id }), onClose);
            }}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Delete client
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
