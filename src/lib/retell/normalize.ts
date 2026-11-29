// Pure helpers that turn a Retell call object into our Call columns.
// Field names follow https://docs.retellai.com/api-references/get-call
import type { CallOutcome } from "@prisma/client";

export type TranscriptTurn = { speaker: "agent" | "caller" | "transfer"; text: string };

export type RetellCallLike = {
  call_id: string;
  agent_id?: string | null;
  agent_name?: string | null;
  call_type?: string | null;
  call_status?: string | null;
  direction?: string | null;
  from_number?: string | null;
  to_number?: string | null;
  start_timestamp?: number | null;
  end_timestamp?: number | null;
  duration_ms?: number | null;
  disconnection_reason?: string | null;
  transcript?: string | null;
  transcript_object?: { role?: string; content?: string }[] | null;
  recording_url?: string | null;
  transfer_destination?: unknown;
  call_analysis?: {
    call_summary?: string | null;
    user_sentiment?: string | null;
    call_successful?: boolean | null;
    in_voicemail?: boolean | null;
    custom_analysis_data?: Record<string, unknown> | null;
  } | null;
  [key: string]: unknown;
};

/** disconnection_reason values that mean the caller was handed to a human. */
const TRANSFER_REASONS = new Set(["call_transfer", "transfer_bridged"]);
/** Calls that never connected or errored count as unsuccessful. */
const FAILED_REASONS = new Set([
  "dial_busy",
  "dial_failed",
  "dial_no_answer",
  "invalid_destination",
  "marked_as_spam",
  "user_declined",
]);

function isBlank(v: unknown) {
  return v === undefined || v === null || (typeof v === "string" && v.trim() === "");
}

/**
 * Merge a newer (possibly partial) payload over what we already stored, so a
 * thinner event never erases richer fields (e.g. call_ended after call_analyzed).
 */
export function mergeRetellCall(
  existing: RetellCallLike | null | undefined,
  incoming: RetellCallLike,
): RetellCallLike {
  if (!existing) return incoming;
  const merged: RetellCallLike = { ...existing };
  for (const [key, value] of Object.entries(incoming)) {
    if (isBlank(value)) continue;
    if (Array.isArray(value) && value.length === 0 && Array.isArray(existing[key])) continue;
    merged[key] = value;
  }
  if (existing.call_analysis || incoming.call_analysis) {
    const analysis: Record<string, unknown> = { ...(existing.call_analysis ?? {}) };
    for (const [key, value] of Object.entries(incoming.call_analysis ?? {})) {
      if (!isBlank(value)) analysis[key] = value;
    }
    merged.call_analysis = analysis as RetellCallLike["call_analysis"];
  }
  return merged;
}

export function toTranscript(call: RetellCallLike): TranscriptTurn[] {
  if (Array.isArray(call.transcript_object) && call.transcript_object.length) {
    return call.transcript_object
      .filter((t) => t && typeof t.content === "string" && t.content.trim())
      .map((t) => ({
        speaker: t.role === "agent" ? "agent" : t.role === "transfer_target" ? "transfer" : "caller",
        text: t.content!.trim(),
      }));
  }
  if (typeof call.transcript === "string" && call.transcript.trim()) {
    // Plain transcript is "Agent: …\nUser: …"
    const turns: TranscriptTurn[] = [];
    for (const line of call.transcript.split(/\n+/)) {
      const m = line.match(/^\s*(Agent|User)\s*:\s*(.*)$/i);
      if (m) {
        turns.push({ speaker: m[1].toLowerCase() === "agent" ? "agent" : "caller", text: m[2].trim() });
      } else if (turns.length && line.trim()) {
        turns[turns.length - 1].text += ` ${line.trim()}`;
      }
    }
    return turns;
  }
  return [];
}

export function deriveCallColumns(call: RetellCallLike) {
  const analysis = call.call_analysis ?? null;
  const reason = call.disconnection_reason ?? null;
  const voicemail = analysis?.in_voicemail === true || reason === "voicemail_reached";
  const transferred =
    (reason != null && TRANSFER_REASONS.has(reason)) || !isBlank(call.transfer_destination);

  let outcome: CallOutcome | null = null;
  if (voicemail) outcome = "VOICEMAIL";
  else if (transferred) outcome = "TRANSFERRED";
  else if (analysis?.call_successful === true) outcome = "SUCCESSFUL";
  else if (analysis?.call_successful === false) outcome = "UNSUCCESSFUL";
  else if (reason && (FAILED_REASONS.has(reason) || reason.startsWith("error"))) {
    outcome = "UNSUCCESSFUL";
  }

  const start = call.start_timestamp ?? null;
  const end = call.end_timestamp ?? null;
  const durationMs =
    call.duration_ms ?? (start != null && end != null ? Math.max(0, end - start) : 0);

  const transcript = toTranscript(call);

  return {
    agentId: call.agent_id ?? "unknown",
    agentName: call.agent_name ?? null,
    direction: call.direction ?? null,
    callStatus: call.call_status ?? null,
    startedAt: start != null ? new Date(start) : null,
    endedAt: end != null ? new Date(end) : null,
    durationSeconds: Math.round(durationMs / 1000),
    fromNumber: call.from_number ?? null,
    toNumber: call.to_number ?? null,
    outcome,
    sentiment: analysis?.user_sentiment ?? null,
    disconnectionReason: reason,
    transferred,
    voicemail,
    summary: analysis?.call_summary ?? null,
    transcript: transcript.length ? transcript : null,
    transcriptText: transcript.length ? transcript.map((t) => t.text).join("\n") : null,
    recordingUrl: call.recording_url ?? null,
    analyzed: analysis != null,
  };
}
