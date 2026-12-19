/** Seeds the AI workforce registry, a live task register and two pending approvals. */
import { eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db/client";
import { opsAgents, opsApprovals, opsTasks } from "../src/db/schema";

const AGENTS = [
  { code: "chief_operating", name: "AI Chief Operating Officer", department: "Executive", status: "active" as const, scopes: ["coverage:read", "quality:read", "metrics:read"], notes: "Coordinates work; cannot approve gated actions." },
  { code: "curriculum_research", name: "AI Curriculum Research Manager", department: "Curriculum", status: "active" as const, scopes: ["syllabus:propose", "coverage:read"], notes: "May propose sources and requirement changes; cannot verify them." },
  { code: "educational_content", name: "AI Educational Content Manager", department: "Curriculum", status: "active" as const, scopes: ["curriculum:propose", "coverage:read"], notes: "Submits drafts only." },
  { code: "video_production", name: "AI Video Production Manager", department: "Production", status: "planned" as const, scopes: ["content:submit"], notes: "No video provider connected." },
  { code: "quality_assurance", name: "AI Educational Quality Assurance Manager", department: "Quality", status: "active" as const, scopes: ["quality:read", "coverage:read"], notes: "Reports findings; cannot approve publication." },
  { code: "marketing_growth", name: "AI Marketing and Growth Manager", department: "Growth", status: "planned" as const, scopes: [], notes: "Needs founder approval for spend and public claims." },
  { code: "customer_success", name: "AI Sales and Customer Success Manager", department: "Customer", status: "active" as const, scopes: ["support:read"], notes: "No access to certificates or billing mutations." },
  { code: "finance_analyst", name: "AI Finance and Revenue Analyst", department: "Finance", status: "active" as const, scopes: ["metrics:read"], notes: "Advisory only; cannot move money." },
  { code: "technical_ops", name: "AI Technical Operations Manager", department: "Technical", status: "active" as const, scopes: ["quality:read", "metrics:read"], notes: "Files incidents; cannot deploy." },
];

async function main() {
  const db = await getDb();
  for (const agent of AGENTS) {
    await db
      .insert(opsAgents)
      .values(agent)
      .onConflictDoUpdate({
        target: opsAgents.code,
        set: { name: agent.name, department: agent.department, status: agent.status, scopes: agent.scopes, notes: agent.notes },
      });
  }

  const tasks = [
    {
      reference: "OPS-1001",
      workflow: "syllabus_change",
      title: "Grade 1 piano: confirm technical work wording against the February 2026 online edition",
      assigneeCode: "curriculum_research",
      status: "awaiting_approval" as const,
      priority: 1,
      requiresApproval: true,
      input: { document: "Piano syllabus 2023", pages: "31-32, 100-102" },
      output: { proposed: "No change to transcribed text; page references re-checked." },
    },
    {
      reference: "OPS-1002",
      workflow: "video_production",
      title: "Render lesson video for G1-F2F-T1 (scales)",
      assigneeCode: "video_production",
      status: "blocked" as const,
      priority: 2,
      requiresApproval: false,
      blockedReason: "No video provider or approved script exists.",
    },
    {
      reference: "OPS-1003",
      workflow: "support",
      title: "Student cannot open Grade 1 lesson after subscribing",
      assigneeCode: "customer_success",
      status: "in_progress" as const,
      priority: 1,
      requiresApproval: false,
      input: { channel: "in-app", plan: "monthly" },
    },
    {
      reference: "OPS-1004",
      workflow: "marketing_campaign",
      title: "Proposed 4-week launch campaign for Grade 1 piano",
      assigneeCode: "marketing_growth",
      status: "awaiting_approval" as const,
      priority: 3,
      requiresApproval: true,
      input: { channels: ["organic", "paid social"], budgetCents: 50000 },
    },
    {
      reference: "OPS-1005",
      workflow: "finance_report",
      title: "Monthly revenue summary",
      assigneeCode: "finance_analyst",
      status: "done" as const,
      priority: 3,
      requiresApproval: false,
      output: { note: "No active paid subscriptions; MRR reported as zero rather than estimated." },
    },
  ];

  for (const task of tasks) {
    await db
      .insert(opsTasks)
      .values(task)
      .onConflictDoUpdate({
        target: opsTasks.reference,
        set: { status: task.status, blockedReason: "blockedReason" in task ? task.blockedReason : null, updatedAt: new Date() },
      });
  }

  const [reviewTask] = await db.select().from(opsTasks).where(eq(opsTasks.reference, "OPS-1001")).limit(1);
  const [campaignTask] = await db.select().from(opsTasks).where(eq(opsTasks.reference, "OPS-1004")).limit(1);

  const approvals = [
    {
      taskId: reviewTask?.id ?? null,
      actionType: "content_acceptance",
      title: "Accept re-verified Grade 1 technical work text",
      rationale: "Researcher re-read pages 31-32 and 100-102 of the official syllabus and proposes no text change.",
      expectedImpact: "Lesson T1 stays grounded; no student-facing change.",
      risks: "If the source is superseded later, the lesson must be re-checked.",
      costCents: 0,
      requestedBy: "curriculum_research",
    },
    {
      taskId: campaignTask?.id ?? null,
      actionType: "advertising_spend",
      title: "Approve 500.00 USD launch campaign spend",
      rationale: "Four-week organic plus paid social plan for the Grade 1 piano course.",
      expectedImpact: "Estimated reach under 20k; conversion unknown until measured.",
      risks: "No payment provider is live, so paid traffic cannot convert yet.",
      costCents: 50000,
      requestedBy: "marketing_growth",
    },
  ];

  for (const approval of approvals) {
    const existing = await db.select({ id: opsApprovals.id }).from(opsApprovals).where(eq(opsApprovals.title, approval.title)).limit(1);
    if (existing.length === 0) await db.insert(opsApprovals).values(approval);
  }

  console.log(`Workforce seeded: ${AGENTS.length} agents, ${tasks.length} tasks, ${approvals.length} approval requests.`);
  await closeDb();
}

main();
