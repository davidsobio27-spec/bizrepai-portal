import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, Building2, MessageSquareText, PhoneForwarded, PhoneOff } from "lucide-react";
import { OutcomeBadge, SentimentBadge } from "@/components/dashboard/badges";
import { EmptyState } from "@/components/dashboard/empty-state";
import { RevenueEditor } from "@/components/dashboard/revenue-editor";
import { AudioPlayer } from "@/components/ui/audio-player";
import { agencyTimezone } from "@/lib/agency";
import { callScope, requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/prisma";
import type { TranscriptTurn } from "@/lib/retell/normalize";
import { formatDateTime, resolveTimeZone } from "@/lib/timezone";
import { cn, formatCurrency, formatDuration, formatPhone } from "@/lib/utils";

export const metadata = { title: "Call details" };

function humanize(value: string | null) {
  if (!value) return "—";
  return value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export default async function CallDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) notFound();

  // Tenant scope is part of the lookup: a client can't open another client's call.
  const call = await prisma.call.findFirst({
    where: { AND: [{ id }, callScope(user)] },
    include: { client: { select: { id: true, businessName: true, timezone: true } } },
  });
  if (!call) notFound();

  const timeZone = resolveTimeZone(
    user.role === "CLIENT" ? user.client?.timezone : call.client?.timezone,
    await agencyTimezone(),
  );
  const transcript = (Array.isArray(call.transcript) ? call.transcript : []) as unknown as TranscriptTurn[];
  const isAdmin = user.role === "ADMIN";

  return (
    <div className="space-y-6">
      <Link href="/calls" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back to calls
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {call.startedAt ? formatDateTime(call.startedAt, timeZone, { weekday: true }) : "Call"}
          </h2>
          <p className="text-sm text-muted-foreground">Duration {formatDuration(call.durationSeconds)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <OutcomeBadge outcome={call.outcome} />
          <SentimentBadge sentiment={call.sentiment} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <InfoCard icon={Bot} label="Agent" value={call.agentName ?? "—"} />
        <InfoCard
          icon={PhoneForwarded}
          label="To / From"
          value={
            <span className="tabular-nums">
              {formatPhone(call.toNumber)}
              <span className="block text-muted-foreground">from {formatPhone(call.fromNumber)}</span>
            </span>
          }
        />
        <InfoCard icon={Building2} label="Client" value={call.client?.businessName ?? "Unassigned"} />
        <InfoCard icon={PhoneOff} label="Disconnection reason" value={humanize(call.disconnectionReason)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <Card title="Analysis">
            <dl className="divide-y text-sm">
              <Row label="Outcome" value={<OutcomeBadge outcome={call.outcome} />} />
              <Row label="Sentiment" value={<SentimentBadge sentiment={call.sentiment} />} />
              <Row label="Voicemail" value={call.voicemail ? "Yes" : "No"} />
              <Row label="Transferred" value={call.transferred ? "Yes" : "No"} />
            </dl>
          </Card>

          <Card title="Revenue">
            {isAdmin ? (
              <RevenueEditor callId={call.id} initial={call.revenue?.toFixed(2) ?? null} />
            ) : (
              <p className="text-lg font-semibold tabular-nums">
                {call.revenue != null ? formatCurrency(call.revenue.toString()) : "—"}
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Summary">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {call.summary ?? (call.analyzedAt ? "No summary for this call." : "Retell is still analysing this call.")}
            </p>
          </Card>

          <Card title="Recording">
            {call.recordingUrl ? (
              <AudioPlayer key={call.recordingUrl} src={call.recordingUrl} />
            ) : (
              <p className="text-sm text-muted-foreground">No recording available.</p>
            )}
          </Card>
        </div>
      </div>

      <Card title="Transcript">
        {transcript.length === 0 ? (
          <EmptyState icon={MessageSquareText} title="No transcript" description="This call has no transcript yet." />
        ) : (
          <ol className="space-y-3">
            {transcript.map((turn, i) => {
              const agent = turn.speaker === "agent";
              return (
                <li key={i} className={cn("flex", agent ? "justify-start" : "justify-end")}>
                  <div className={cn("max-w-[85%] sm:max-w-[70%]")}>
                    <div className={cn("mb-1 text-xs text-muted-foreground", !agent && "text-right")}>
                      {agent ? "Agent" : turn.speaker === "transfer" ? "Transfer" : "Caller"}
                    </div>
                    <div
                      className={cn(
                        "rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                        agent ? "rounded-tl-sm border bg-secondary/60" : "rounded-tr-sm bg-brand text-brand-foreground",
                      )}
                    >
                      {turn.text}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h3 className="mb-3 text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}

function InfoCard({ icon: Icon, label, value }: { icon: typeof Bot; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </div>
      <div className="mt-2 text-sm font-medium">{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
