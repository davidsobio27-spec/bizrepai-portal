/**
 * Demo data: one agency, one admin, two clients with logins, and ~45 days of
 * realistic fake calls. All names and numbers are fictional (555-01xx).
 *
 *   npm run db:seed
 *
 * Safe to re-run: it replaces the demo clients and demo calls only.
 */
import "dotenv/config";
import { PrismaClient, type CallOutcome } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

// Demo credentials (local development only — change or delete before going live).
const DEMO_ADMIN = { username: "admin", password: "BizRepDemo!2026", name: "Alex Rivera" };
const DEMO_CLIENTS = [
  {
    id: "demo_client_brightsmile",
    businessName: "BrightSmile Dental",
    timezone: "America/New_York",
    username: "brightsmile",
    password: "ClientDemo!2026",
    agents: [
      { id: "agent_demo_brightsmile_front", name: "BrightSmile Front Desk" },
      { id: "agent_demo_brightsmile_after", name: "BrightSmile After Hours" },
    ],
    toNumber: "+15555550142",
    revenueRange: [120, 450],
  },
  {
    id: "demo_client_summit",
    businessName: "Summit Plumbing Co.",
    timezone: "America/Denver",
    username: "summitplumbing",
    password: "ClientDemo!2026",
    agents: [{ id: "agent_demo_summit_dispatch", name: "Summit Dispatch" }],
    toNumber: "+15555550177",
    revenueRange: [180, 900],
  },
] as const;

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// Deterministic PRNG so the demo looks the same each run.
let seed = 20261129;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const between = (a: number, b: number) => Math.round(a + rand() * (b - a));

const CALLERS = ["Jordan", "Priya", "Marcus", "Elena", "Sam", "Taylor", "Chris", "Nina", "Omar", "Grace"];

type Script = {
  outcome: CallOutcome;
  sentiment: string;
  reason: string;
  summary: (name: string) => string;
  turns: (name: string, biz: string) => [("agent" | "caller"), string][];
  revenue: boolean;
};

const DENTAL: Script[] = [
  {
    outcome: "SUCCESSFUL",
    sentiment: "Positive",
    reason: "user_hangup",
    revenue: true,
    summary: (n) => `${n} booked a cleaning and check-up for next Tuesday at 10am. New patient; insurance details collected.`,
    turns: (n, b) => [
      ["agent", `Thanks for calling ${b}, this is the virtual receptionist. How can I help?`],
      ["caller", `Hi, I'd like to book a cleaning. I'm a new patient.`],
      ["agent", `Happy to help. Could I get your full name?`],
      ["caller", `It's ${n} Fictional.`],
      ["agent", `Thanks ${n}. We have Tuesday at 10am or Thursday at 2pm. Which works better?`],
      ["caller", `Tuesday at 10 is great.`],
      ["agent", `You're booked for Tuesday at 10am. Do you have dental insurance?`],
      ["caller", `Yes, through my employer. Demo Dental Plan.`],
      ["agent", `Perfect, I've noted that. You'll get a text confirmation shortly. Anything else?`],
      ["caller", `No, that's everything. Thanks!`],
    ],
  },
  {
    outcome: "TRANSFERRED",
    sentiment: "Neutral",
    reason: "call_transfer",
    revenue: false,
    summary: (n) => `${n} reported a cracked tooth and pain. Agent transferred the call to the on-call dentist.`,
    turns: (n) => [
      ["agent", `Thanks for calling, how can I help today?`],
      ["caller", `I think I cracked a tooth and it really hurts.`],
      ["agent", `I'm sorry to hear that, ${n}. That sounds urgent, let me connect you with our on-call dentist now.`],
      ["caller", `Okay, thank you.`],
    ],
  },
  {
    outcome: "VOICEMAIL",
    sentiment: "Unknown",
    reason: "voicemail_reached",
    revenue: false,
    summary: () => `Outbound appointment reminder reached voicemail; message left with the clinic's callback number.`,
    turns: () => [["agent", `Hi, this is a reminder about your appointment tomorrow. Please call us back to confirm.`]],
  },
  {
    outcome: "UNSUCCESSFUL",
    sentiment: "Negative",
    reason: "user_hangup",
    revenue: false,
    summary: (n) => `${n} asked about pricing for whitening but hung up before an appointment could be booked.`,
    turns: () => [
      ["agent", `Thanks for calling, how can I help?`],
      ["caller", `How much is teeth whitening?`],
      ["agent", `Whitening starts at a consultation. Would you like me to book one?`],
      ["caller", `I just want a price. Never mind.`],
    ],
  },
];

const PLUMBING: Script[] = [
  {
    outcome: "SUCCESSFUL",
    sentiment: "Positive",
    reason: "agent_hangup",
    revenue: true,
    summary: (n) => `${n} has a leaking water heater. Technician visit booked for tomorrow 8–10am; address confirmed.`,
    turns: (n, b) => [
      ["agent", `${b}, how can we help?`],
      ["caller", `My water heater is leaking all over the garage floor.`],
      ["agent", `Sorry about that. First, can you turn off the cold water supply valve on top of the heater?`],
      ["caller", `Okay, done.`],
      ["agent", `Great. I can get a technician to you tomorrow between 8 and 10am. Can I take your name and address?`],
      ["caller", `${n}, 42 Example Lane.`],
      ["agent", `You're booked, ${n}. The technician will text when on the way.`],
    ],
  },
  {
    outcome: "TRANSFERRED",
    sentiment: "Negative",
    reason: "call_transfer",
    revenue: false,
    summary: (n) => `${n} has a burst pipe and active flooding. Emergency — transferred to the on-call plumber.`,
    turns: () => [
      ["agent", `Summit Plumbing, what's going on?`],
      ["caller", `A pipe burst under the sink and water is everywhere!`],
      ["agent", `That's an emergency. Shut the main water valve if you can — I'm connecting you to our on-call plumber right now.`],
    ],
  },
  {
    outcome: "SUCCESSFUL",
    sentiment: "Neutral",
    reason: "user_hangup",
    revenue: true,
    summary: (n) => `${n} requested a quote for replacing a kitchen faucet. Estimate visit scheduled Friday afternoon.`,
    turns: (n) => [
      ["agent", `Hi, thanks for calling. How can I help?`],
      ["caller", `I want a quote to replace my kitchen faucet.`],
      ["agent", `Sure, ${n}. We can send someone for a free estimate Friday afternoon. Does that work?`],
      ["caller", `Yes, Friday works.`],
    ],
  },
  {
    outcome: "UNSUCCESSFUL",
    sentiment: "Neutral",
    reason: "dial_no_answer",
    revenue: false,
    summary: () => `Callback attempt went unanswered.`,
    turns: () => [],
  },
];

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

  await prisma.agency.upsert({
    where: { id: "agency" },
    create: { id: "agency", brandName: "BizRepAi", primaryColor: "#7c5cff", defaultTimezone: "America/New_York" },
    update: {},
  });

  const adminHash = await bcrypt.hash(DEMO_ADMIN.password, 12);
  await prisma.user.upsert({
    where: { username: DEMO_ADMIN.username },
    create: { username: DEMO_ADMIN.username, name: DEMO_ADMIN.name, passwordHash: adminHash, role: "ADMIN" },
    update: {},
  });

  // Replace demo clients (cascades to their users and agent mappings) and demo calls.
  await prisma.call.deleteMany({ where: { retellCallId: { startsWith: "demo_call_" } } });
  await prisma.client.deleteMany({ where: { id: { in: DEMO_CLIENTS.map((c) => c.id) } } });

  const now = Date.now();
  let total = 0;
  for (const c of DEMO_CLIENTS) {
    await prisma.client.create({
      data: {
        id: c.id,
        businessName: c.businessName,
        timezone: c.timezone,
        notes: "Demo client created by the seed script.",
        users: {
          create: {
            username: c.username,
            name: c.businessName,
            passwordHash: await bcrypt.hash(c.password, 12),
            role: "CLIENT",
          },
        },
        agents: { create: c.agents.map((a) => ({ retellAgentId: a.id, agentName: a.name })) },
      },
    });

    const scripts = c.id === "demo_client_summit" ? PLUMBING : DENTAL;
    const rows = [];
    for (let day = 44; day >= 0; day--) {
      const count = between(1, day < 7 ? 9 : 6);
      for (let i = 0; i < count; i++) {
        // Business hours-ish, local-ish to the client.
        const start = new Date(now - day * 86_400_000 - between(0, 9) * 3_600_000 - between(0, 59) * 60_000);
        if (start.getTime() > now) continue;
        const script = pick(scripts);
        const name = pick(CALLERS);
        const duration = script.reason === "dial_no_answer" ? 0 : script.reason === "voicemail_reached" ? between(15, 40) : between(45, 420);
        const agent = pick<{ id: string; name: string }>(c.agents);
        const turns = script.turns(name, c.businessName).map(([speaker, text]) => ({ speaker, text }));
        const callId = `demo_call_${c.id}_${day}_${i}`;
        rows.push({
          retellCallId: callId,
          clientId: c.id,
          agentId: agent.id,
          agentName: agent.name,
          direction: script.outcome === "VOICEMAIL" ? "outbound" : "inbound",
          callStatus: script.reason === "dial_no_answer" ? "not_connected" : "ended",
          startedAt: start,
          endedAt: new Date(start.getTime() + duration * 1000),
          durationSeconds: duration,
          fromNumber: `+1555555${String(between(100, 199)).padStart(4, "0")}`,
          toNumber: c.toNumber,
          outcome: script.outcome,
          sentiment: script.sentiment,
          disconnectionReason: script.reason,
          transferred: script.outcome === "TRANSFERRED",
          voicemail: script.outcome === "VOICEMAIL",
          summary: script.summary(name),
          transcript: turns.length ? turns : undefined,
          transcriptText: turns.map((t) => t.text).join("\n") || null,
          recordingUrl: null,
          revenue: script.revenue && rand() < 0.6 ? between(c.revenueRange[0], c.revenueRange[1]).toFixed(2) : null,
          analyzedAt: start,
          createdAt: start,
          raw: { call_id: callId, agent_id: agent.id, demo: true },
        });
      }
    }
    await prisma.call.createMany({ data: rows });
    total += rows.length;
  }

  console.log(`Seeded agency, admin "${DEMO_ADMIN.username}", ${DEMO_CLIENTS.length} clients, ${total} calls.`);
  console.log("Demo logins are listed in README.md (Local development).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
