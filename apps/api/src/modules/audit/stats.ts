import { sql, type Kysely } from "kysely";
import { getDatabaseDialect } from "../../database/client.js";
import type { DatabaseSchema } from "../../database/schema.js";
import { filteredAuditQuery, type AuditFilters } from "./query.js";

const HOUR = 3_600_000;
const BEIJING_OFFSET = 8 * HOUR;

export async function auditStats(database: Kysely<DatabaseSchema>, filters: AuditFilters, userId?: string) {
  const query = filteredAuditQuery(database, filters, userId);
  const counts = () => [
    sql<number>`COUNT(*)`.as("total"),
    sql<number>`COALESCE(SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END), 0)`.as("succeeded"),
    sql<number>`COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0)`.as("failed"),
  ];
  const row = await query.select([
    ...counts(),
    sql<number>`COALESCE(SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END), 0)`.as("running"),
    sql<number>`COALESCE(SUM(CASE WHEN status = 'unknown' THEN 1 ELSE 0 END), 0)`.as("unknown"),
    sql<number | null>`AVG(CASE WHEN status IN ('succeeded', 'failed') THEN durationMs END)`.as("averageDurationMs"),
    sql<string | null>`MIN(createdAt)`.as("first"),
    sql<string | null>`MAX(createdAt)`.as("last"),
  ]).executeTakeFirstOrThrow();
  const total = Number(row.total);
  const succeeded = Number(row.succeeded);
  const failed = Number(row.failed);
  const running = Number(row.running);
  const unknown = Number(row.unknown);
  const averageDurationMs = row.averageDurationMs === null ? null : Number(row.averageDurationMs);
  const summary = { total, succeeded, failed, running, unknown,
    successRate: succeeded + failed ? succeeded / (succeeded + failed) : null,
    averageDurationMs };
  const start = filters.from ? Date.parse(filters.from) : row.first ? Date.parse(row.first) : undefined;
  const end = filters.to ? Date.parse(filters.to) : row.last ? Date.parse(row.last) + 1 : undefined;
  const span = start !== undefined && end !== undefined ? end - start : 0;
  const interval = span <= 48 * HOUR ? "hour" : span <= 90 * 24 * HOUR ? "day" : "month";
  const trend: Array<{ time: string; total: number; succeeded: number; failed: number }> = [];
  if (start === undefined || end === undefined || start >= end) return { summary, interval, trend };

  const format = interval === "hour" ? "%Y-%m-%dT%H:00:00+08:00" : interval === "day" ? "%Y-%m-%dT00:00:00+08:00" : "%Y-%m-01T00:00:00+08:00";
  const bucket = getDatabaseDialect(database) === "postgres"
    ? sql<string>`to_char(date_trunc(${interval}, (${sql.ref("createdAt")}::timestamptz AT TIME ZONE 'Asia/Shanghai')), 'YYYY-MM-DD"T"HH24:MI:SS') || '+08:00'`
    : sql<string>`strftime(${format}, createdAt, '+8 hours')`;
  const rows = await query.select([bucket.as("time"), ...counts()]).groupBy(bucket).orderBy("time").execute();
  const byTime = new Map(rows.map((entry) => [entry.time, {
    time: entry.time,
    total: Number(entry.total),
    succeeded: Number(entry.succeeded),
    failed: Number(entry.failed),
  }]));
  const cursor = new Date(start + BEIJING_OFFSET);
  cursor.setUTCMinutes(0, 0, 0);
  if (interval !== "hour") cursor.setUTCHours(0);
  if (interval === "month") cursor.setUTCDate(1);
  while (cursor.getTime() < end + BEIJING_OFFSET) {
    const time = `${cursor.toISOString().slice(0, 19)}+08:00`;
    trend.push(byTime.get(time) ?? { time, total: 0, succeeded: 0, failed: 0 });
    if (interval === "hour") cursor.setUTCHours(cursor.getUTCHours() + 1);
    else if (interval === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return { summary, interval, trend };
}
