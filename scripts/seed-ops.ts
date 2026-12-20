/** Add missing planned roles only. Never overwrite roles or fabricate work. */
import { getDb, closeDb } from "../src/db/client";
import { opsAgents } from "../src/db/schema";
import { WORKFORCE } from "../src/lib/ops/workforce";

async function main() {
  const db = await getDb();
  const inserted = await db.insert(opsAgents).values(WORKFORCE.map((agent) => ({
    code: agent.code, name: agent.name, department: agent.department,
    notes: agent.objective, status: "planned" as const, scopes: [],
  }))).onConflictDoNothing().returning({ code: opsAgents.code });
  console.log(`Added ${inserted.length} planned roles. Existing records were preserved; no agents were connected or tasks created.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(closeDb);
