import { rm } from "node:fs/promises";
import path from "node:path";
import { loadEnv } from "./_env";

loadEnv();

async function main() {
  if (process.env.DATABASE_URL) {
    console.error("Refusing to reset: DATABASE_URL points at a real database.");
    process.exit(1);
  }
  const dataDir = path.resolve(process.cwd(), process.env.PGLITE_DATA_DIR ?? ".data/pglite");
  await rm(dataDir, { recursive: true, force: true });
  await rm(path.resolve(process.cwd(), ".data/uploads"), { recursive: true, force: true });
  console.log(`Removed local database and uploads at ${path.dirname(dataDir)}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
