import { eq, sql } from "drizzle-orm";
import { db, type Db } from "@/db/client";
import { rateLimits } from "@/db/schema";

export interface LimitStatus {
  allowed: boolean;
  /** Seconds until the block lifts. 0 when allowed. */
  retryAfterSeconds: number;
}

/** Is this key currently blocked? Does not change any counter. */
export async function checkLimit(key: string, limit: number, now = new Date(), d: Db = db): Promise<LimitStatus> {
  const [row] = await d.select().from(rateLimits).where(eq(rateLimits.key, key)).limit(1);
  if (row && row.resetAt > now && row.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Count one event against `key`. The first event opens a window of `windowSeconds`;
 * the counter restarts once the window has passed. A single atomic upsert, so
 * concurrent requests can't under-count.
 */
export async function recordHit(key: string, windowSeconds: number, now = new Date(), d: Db = db) {
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  await d
    .insert(rateLimits)
    .values({ key, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN ${resetAt} ELSE ${rateLimits.resetAt} END`,
      },
    });
}

export async function clearLimit(key: string, d: Db = db) {
  await d.delete(rateLimits).where(eq(rateLimits.key, key));
}

export function describeWait(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? "a minute" : `${minutes} minutes`;
}
