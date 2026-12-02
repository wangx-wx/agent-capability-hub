import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Sqlite from "better-sqlite3";
import { Kysely, PostgresDialect, SqliteDialect } from "kysely";
import { Pool } from "pg";
import type { DatabaseSchema } from "./schema.js";

export type DatabaseDialect = "sqlite" | "postgres";

export type DatabaseConfig =
  | { dialect: "sqlite"; path?: string }
  | { dialect: "postgres"; connectionString: string };

const databaseDialects = new WeakMap<Kysely<DatabaseSchema>, DatabaseDialect>();

function databaseConfigFromEnv(): DatabaseConfig {
  const dialect = process.env.DATABASE_DIALECT ?? "sqlite";
  if (dialect === "sqlite") {
    return { dialect, path: process.env.DATABASE_PATH ?? "../../data/agent-capability-hub.sqlite" };
  }
  if (dialect === "postgres") {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) throw new Error("DATABASE_URL is required when DATABASE_DIALECT=postgres");
    return { dialect, connectionString };
  }
  throw new Error(`Unsupported DATABASE_DIALECT: ${dialect}`);
}

export function createDatabase(config?: DatabaseConfig | string) {
  const selected = typeof config === "string"
    ? { dialect: "sqlite" as const, path: config }
    : config ?? databaseConfigFromEnv();

  if (selected.dialect === "postgres") {
    if (!selected.connectionString.trim()) throw new Error("DATABASE_URL is required when DATABASE_DIALECT=postgres");
    const database = new Kysely<DatabaseSchema>({
      dialect: new PostgresDialect({ pool: new Pool({ connectionString: selected.connectionString }) }),
    });
    databaseDialects.set(database, selected.dialect);
    return database;
  }

  const path = selected.path ?? "../../data/agent-capability-hub.sqlite";
  const databasePath = path === ":memory:" ? path : resolve(process.cwd(), path);
  if (databasePath !== ":memory:") mkdirSync(dirname(databasePath), { recursive: true });

  const sqlite = new Sqlite(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  const database = new Kysely<DatabaseSchema>({ dialect: new SqliteDialect({ database: sqlite }) });
  databaseDialects.set(database, selected.dialect);
  return database;
}

export function getDatabaseDialect(database: Kysely<DatabaseSchema>): DatabaseDialect {
  return databaseDialects.get(database) ?? "sqlite";
}
