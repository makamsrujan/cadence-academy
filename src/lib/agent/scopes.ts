/**
 * Agent permissions are explicit, narrow strings. No scope grants access to
 * student recordings, certificates, payment credentials or admin controls;
 * those are not exposed by the agent API at all.
 */
export const AGENT_SCOPES = [
  "coverage:read",
  "syllabus:propose",
  "quality:read",
  "ops:work",
  "curriculum:propose",
  "content:submit",
  "support:read",
  "metrics:read",
] as const;

export type AgentScope = (typeof AGENT_SCOPES)[number];

export const SCOPE_DESCRIPTION: Record<AgentScope, string> = {
  "coverage:read": "Read syllabus coverage and missing-requirement reports.",
  "syllabus:propose": "Propose official source records and requirement changes. Proposals are never applied automatically.",
  "quality:read": "Read structural validation findings and production readiness totals.",
  "ops:work": "Read and update operational tasks assigned to this agent. Agents can never complete a task; a human confirms completion.",
  "curriculum:propose": "Submit proposed curriculum updates for human approval.",
  "content:submit": "Submit draft lessons and assets that remain unpublished until reviewed.",
  "support:read": "Read minimal subscription state for a named account.",
  "metrics:read": "Read aggregated, non-identifying platform metrics.",
};

export function hasScope(scopes: string[], required: AgentScope): boolean {
  return scopes.includes(required);
}
