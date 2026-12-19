import { PGlite } from "@electric-sql/pglite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";

/**
 * One query surface for both runtimes. PGlite gives us real PostgreSQL semantics
 * (enums, jsonb, arrays, constraints) for local development and tests without a
 * server; production points at managed Postgres through node-postgres.
 */
export type Database = PgDatabase<any, any, any>;

type Holder = {
  db: Database;
  driver: "pglite" | "postgres";
  close: () => Promise<void>;
};

const globalForDb = globalThis as unknown as { __cadenceDb?: Promise<Holder> };

function buildHolder(): Holder {
  const url = process.env.DATABASE_URL;

  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const pool = new Pool({
      connectionString: url,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      ssl: process.env.DATABASE_SSL === "disable" ? undefined : { rejectUnauthorized: false },
    });
    return {
      db: drizzleNodePg(pool) as unknown as Database,
      driver: "postgres",
      close: () => pool.end(),
    };
  }

  const dataDir = process.env.PGLITE_DATA_DIR ?? ".data/pglite";
  const memory = dataDir === ":memory:";
  if (!memory) mkdirSync(path.dirname(path.resolve(process.cwd(), dataDir)), { recursive: true });
  const client = new PGlite(memory ? undefined : dataDir);
  return {
    db: drizzlePglite(client) as unknown as Database,
    driver: "pglite",
    close: () => client.close(),
  };
}

export async function getDb(): Promise<Database> {
  if (!globalForDb.__cadenceDb) {
    const holder = buildHolder();
    globalForDb.__cadenceDb = Promise.resolve(holder);
  }
  const holder = await globalForDb.__cadenceDb;
  return holder.db;
}

export async function getDbDriver(): Promise<"pglite" | "postgres"> {
  const holder = await globalForDb.__cadenceDb;
  return holder?.driver ?? (process.env.DATABASE_URL ? "postgres" : "pglite");
}

export async function closeDb(): Promise<void> {
  const holder = await globalForDb.__cadenceDb;
  globalForDb.__cadenceDb = undefined;
  await holder?.close();
}
