import { getDb, closeDb } from "../src/db/client";
import { seedPreviewPractice } from "../src/lib/preview-seed";
import { loadEnv } from "./_env";

loadEnv();
async function main() {
  if (process.env.PREVIEW_MODE !== "true") throw new Error("The preview seed requires PREVIEW_MODE=true.");
  const count = await seedPreviewPractice(await getDb());
  console.log(`Preview practice: ${count} original exercises added. No syllabus records or accounts created.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(closeDb);
