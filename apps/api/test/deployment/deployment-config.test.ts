import Sqlite from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { Kysely, SqliteDialect } from "kysely";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { parseOriginList, resolveMcpPublicOrigin, sessionCookieOptions } from "../../src/config/features.js";
import { initializeDatabase } from "../../src/database/initialize.js";
import type { DatabaseSchema } from "../../src/database/schema.js";

describe("Deployment & cross-origin configuration", () => {
  let database: Kysely<DatabaseSchema> | undefined;

  afterEach(async () => {
    await database?.destroy();
    database = undefined;
  });

  it("parses MCP_PUBLIC_ORIGIN, CORS_ALLOWED_ORIGINS, and SESSION_COOKIE_SAME_SITE", () => {
    expect(resolveMcpPublicOrigin(undefined)).toBeNull();
    expect(resolveMcpPublicOrigin("")).toBeNull();
    expect(resolveMcpPublicOrigin("https://w2b-pro.loc.cc:3000/")).toBe("https://w2b-pro.loc.cc:3000");
    expect(() => resolveMcpPublicOrigin("not-a-url")).toThrow(/MCP_PUBLIC_ORIGIN/);
    expect(() => resolveMcpPublicOrigin("ftp://example.com")).toThrow(/MCP_PUBLIC_ORIGIN/);

    expect(parseOriginList(undefined)).toEqual([]);
    expect(parseOriginList("https://a.github.io/, https://b.example.com")).toEqual([
      "https://a.github.io",
      "https://b.example.com",
    ]);

    expect(sessionCookieOptions(undefined)).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/" });
    expect(sessionCookieOptions("lax")).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    expect(sessionCookieOptions("none")).toEqual({ httpOnly: true, sameSite: "none", secure: true, path: "/" });
    expect(sessionCookieOptions("lax", "false")).toEqual({ httpOnly: true, sameSite: "lax", secure: false, path: "/" });
    expect(sessionCookieOptions("strict", "true")).toEqual({ httpOnly: true, sameSite: "strict", secure: true, path: "/" });
    expect(() => sessionCookieOptions("none", "false")).toThrow(/SESSION_COOKIE_SECURE/);
    expect(() => sessionCookieOptions("lax", "invalid")).toThrow(/SESSION_COOKIE_SECURE/);
    expect(() => sessionCookieOptions("invalid")).toThrow(/SESSION_COOKIE_SAME_SITE/);
  });

  it("exposes mcpPublicOrigin via /api/features and handles CORS preflight for allowed origins", async () => {
    database = new Kysely<DatabaseSchema>({
      dialect: new SqliteDialect({ database: new Sqlite(":memory:") }),
    });
    await initializeDatabase(database, { adminUsername: "admin", adminPassword: "test-password-123" });

    const app = createApp(database, {
      mcpPublicOrigin: "https://w2b-pro.loc.cc:3000/",
      corsAllowedOrigins: ["https://wangx-wx.github.io"],
    });

    const preflight = await request(app)
      .options("/api/features")
      .set("Origin", "https://wangx-wx.github.io");
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe("https://wangx-wx.github.io");
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
    expect(preflight.headers.vary).toContain("Origin");

    const allowed = await request(app)
      .get("/api/features")
      .set("Origin", "https://wangx-wx.github.io");
    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({
      agentCollaboration: true,
      mcpPublicOrigin: "https://w2b-pro.loc.cc:3000",
    });
    expect(allowed.headers["access-control-allow-origin"]).toBe("https://wangx-wx.github.io");

    const disallowed = await request(app)
      .get("/api/features")
      .set("Origin", "https://evil.example");
    expect(disallowed.status).toBe(200);
    expect(disallowed.headers["access-control-allow-origin"]).toBeUndefined();

    await app.locals.closeMcp();
  });

  it("applies SameSite=None; Secure on login and logout cookies when configured", async () => {
    database = new Kysely<DatabaseSchema>({
      dialect: new SqliteDialect({ database: new Sqlite(":memory:") }),
    });
    await initializeDatabase(database, { adminUsername: "admin", adminPassword: "test-password-123" });

    const app = createApp(database, {
      sessionCookieSameSite: "none",
    });

    const login = await request(app)
      .post("/api/auth/login")
      .send({ username: "admin", password: "test-password-123" });
    expect(login.status).toBe(200);
    const setCookie = login.headers["set-cookie"]?.[0] ?? "";
    expect(setCookie).toContain("SameSite=None");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("HttpOnly");

    const logout = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", setCookie.split(";")[0]);
    expect(logout.status).toBe(204);
    const clearCookie = logout.headers["set-cookie"]?.[0] ?? "";
    expect(clearCookie).toContain("SameSite=None");
    expect(clearCookie).toContain("Secure");

    await app.locals.closeMcp();
  });
});
