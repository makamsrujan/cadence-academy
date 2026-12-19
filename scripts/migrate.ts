import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { loadEnv } from "./_env";

loadEnv();

async function main() {
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  const url = process.env.DATABASE_URL;

  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const pool = new Pool({
      connectionString: url,
      ssl: process.env.DATABASE_SSL === "disable" ? undefined : { rejectUnauthorized: false },
    });
    await migrateNodePg(drizzleNodePg(pool), { migrationsFolder });
    await pool.end();
    console.log("Applied migrations to PostgreSQL.");
    return;
  }

  const dataDir = process.env.PGLITE_DATA_DIR ?? ".data/pglite";
  if (dataDir !== ":memory:") {
    mkdirSync(path.dirname(path.resolve(process.cwd(), dataDir)), { recursive: true });
  }
  const client = new PGlite(dataDir === ":memory:" ? undefined : dataDir);
  await migratePglite(drizzlePglite(client), { migrationsFolder });
  await client.close();
  console.log(`Applied migrations to embedded PGlite at ${dataDir}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
