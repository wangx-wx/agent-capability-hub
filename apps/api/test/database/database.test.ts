import { afterEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createDatabase } from "../../src/database/client.js";
import { initializeDatabase } from "../../src/database/initialize.js";
import type { DatabaseSchema } from "../../src/database/schema.js";
import type { Kysely } from "kysely";

describe("database initialization", () => {
  let database: Kysely<DatabaseSchema> | undefined;
  const originalDialect = process.env.DATABASE_DIALECT;
  const originalPath = process.env.DATABASE_PATH;
  const originalUrl = process.env.DATABASE_URL;

  afterEach(async () => {
    await database?.destroy();
    database = undefined;
    if (originalDialect === undefined) delete process.env.DATABASE_DIALECT;
    else process.env.DATABASE_DIALECT = originalDialect;
    if (originalPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = originalPath;
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it("creates the latest schema and initial administrator in SQLite", async () => {
    database = createDatabase({ dialect: "sqlite", path: ":memory:" });

    await initializeDatabase(database, {
      adminUsername: "sqlite-admin",
      adminPassword: "sqlite-test-password",
    });

    const admin = await database.selectFrom("users").select("username").executeTakeFirst();
    const resources = await database.selectFrom("resources").select("id").execute();

    expect(admin?.username).toBe("sqlite-admin");
    expect(resources).toHaveLength(4);
  });

  it("selects SQLite from environment configuration", async () => {
    process.env.DATABASE_DIALECT = "sqlite";
    process.env.DATABASE_PATH = ":memory:";
    database = createDatabase();

    await initializeDatabase(database, {
      adminUsername: "configured-admin",
      adminPassword: "configured-test-password",
    });

    const admin = await database.selectFrom("users").select("username").executeTakeFirst();
    expect(admin?.username).toBe("configured-admin");
  });

  it("requires a connection string for PostgreSQL configuration", () => {
    process.env.DATABASE_DIALECT = "postgres";
    delete process.env.DATABASE_URL;

    expect(() => createDatabase()).toThrow("DATABASE_URL is required when DATABASE_DIALECT=postgres");
  });

  it("rejects a blank PostgreSQL connection string", () => {
    expect(() => createDatabase({ dialect: "postgres", connectionString: "  " })).toThrow("DATABASE_URL is required when DATABASE_DIALECT=postgres");
  });

  it.skipIf(!process.env.DATABASE_TEST_URL)("creates the latest schema and initial administrator in PostgreSQL", async () => {
    database = createDatabase({ dialect: "postgres", connectionString: process.env.DATABASE_TEST_URL! });

    await initializeDatabase(database, {
      adminUsername: "postgres-admin",
      adminPassword: "postgres-test-password",
    });

    const admin = await database.selectFrom("users").select("username").where("username", "=", "postgres-admin").executeTakeFirst();
    expect(admin?.username).toBe("postgres-admin");

    const userId = randomUUID();
    const roleId = randomUUID();
    const apiKeyId = randomUUID();
    const now = new Date().toISOString();
    await database.transaction().execute(async (transaction) => {
      await transaction.insertInto("roles").values({ id: roleId, name: `test-${roleId}`, isAdmin: 0, createdAt: now }).execute();
      await transaction.insertInto("users").values({ id: userId, username: `test-${userId}`, passwordHash: "hash", isAdmin: 0, active: 1, createdAt: now }).execute();
      await transaction.insertInto("user_roles").values({ userId, roleId }).execute();
      await transaction.insertInto("api_keys").values({ id: apiKeyId, userId, name: "test", value: `key-${apiKeyId}`, expiresAt: null, revokedAt: null, createdAt: now }).execute();
    });

    const savedKey = await database.selectFrom("api_keys").select(["id", "userId"]).where("id", "=", apiKeyId).executeTakeFirst();
    expect(savedKey).toEqual({ id: apiKeyId, userId });
    await database.deleteFrom("api_keys").where("id", "=", apiKeyId).execute();
    await database.deleteFrom("users").where("id", "=", userId).execute();
    await database.deleteFrom("roles").where("id", "=", roleId).execute();
  });
});
