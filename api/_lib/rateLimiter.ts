import { Timestamp } from 'firebase-admin/firestore';
import type { SourceName } from '../../src/types/series.js';
import { getAdminDb } from './firebaseAdmin.js';

export interface SourceRateConfig {
  maxPerWindow: number;
  windowMs: number;
  maxPerDay: number;
}

export const SOURCE_RATE_LIMITS: Record<SourceName, SourceRateConfig> = {
  mangadex: { maxPerWindow: 4, windowMs: 1_000, maxPerDay: 50_000 },
  metron: { maxPerWindow: 20, windowMs: 60_000, maxPerDay: 5_000 },
  anilist: { maxPerWindow: 30, windowMs: 60_000, maxPerDay: 10_000 },
};

export class RateLimitError extends Error {
  readonly source: SourceName;
  readonly retryAfterSec: number;

  constructor(source: SourceName, retryAfterSec: number, message?: string) {
    super(message ?? `${source} rate limit reached. Retry in ${retryAfterSec}s.`);
    this.name = 'RateLimitError';
    this.source = source;
    this.retryAfterSec = retryAfterSec;
  }
}

interface MemoryRateState {
  windowStartMs: number;
  countInWindow: number;
  dailyDate: string;
  dailyCount: number;
  blockedUntilMs: number | null;
}

const memoryFallback = new Map<SourceName, MemoryRateState>();

function utcDateString(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Parses Retry-After or X-RateLimit-Retry-After headers into bounded seconds [1..300]. */
export function parseRetryAfterSeconds(headers: Headers, nowMs: number = Date.now()): number {
  const raw = headers.get('retry-after') ?? headers.get('x-ratelimit-retry-after');
  if (!raw) return 5;

  const trimmed = raw.trim();
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) {
    // MangaDex X-RateLimit-Retry-After can be a Unix epoch timestamp in seconds
    const deltaSec = numeric > 1_000_000_000 ? Math.ceil(numeric - nowMs / 1000) : Math.ceil(numeric);
    return Math.min(300, Math.max(1, deltaSec));
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const deltaSec = Math.ceil((parsedDate - nowMs) / 1000);
    return Math.min(300, Math.max(1, deltaSec));
  }

  return 5;
}

function evaluateRateWindow(
  current: MemoryRateState | undefined,
  config: SourceRateConfig,
  nowMs: number,
): { allowed: true; next: MemoryRateState } | { allowed: false; retryAfterSec: number } {
  const today = utcDateString(nowMs);

  if (current?.blockedUntilMs && current.blockedUntilMs > nowMs) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.blockedUntilMs - nowMs) / 1000)),
    };
  }

  const dailyCount = current?.dailyDate === today ? current.dailyCount : 0;
  if (dailyCount >= config.maxPerDay) {
    return { allowed: false, retryAfterSec: 300 };
  }

  const inSameWindow = current && nowMs - current.windowStartMs < config.windowMs;
  const windowStartMs = inSameWindow ? current.windowStartMs : nowMs;
  const countInWindow = inSameWindow ? current.countInWindow : 0;

  if (countInWindow >= config.maxPerWindow) {
    const remainingMs = config.windowMs - (nowMs - windowStartMs);
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)) };
  }

  return {
    allowed: true,
    next: {
      windowStartMs,
      countInWindow: countInWindow + 1,
      dailyDate: today,
      dailyCount: dailyCount + 1,
      blockedUntilMs: null,
    },
  };
}

/** Acquires a rate-limit slot across serverless instances via Firestore (or in-memory fallback). */
export async function acquireRateLimit(source: SourceName): Promise<void> {
  const config = SOURCE_RATE_LIMITS[source];
  const nowMs = Date.now();
  const db = getAdminDb();

  if (!db) {
    const outcome = evaluateRateWindow(memoryFallback.get(source), config, nowMs);
    if (!outcome.allowed) {
      throw new RateLimitError(source, outcome.retryAfterSec);
    }
    memoryFallback.set(source, outcome.next);
    return;
  }

  const ref = db.collection('rateLimits').doc(source);
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists ? (snap.data() as Partial<MemoryRateState>) : undefined;
      const current: MemoryRateState | undefined =
        data && typeof data.windowStartMs === 'number' && typeof data.countInWindow === 'number'
          ? {
              windowStartMs: data.windowStartMs,
              countInWindow: data.countInWindow,
              dailyDate: typeof data.dailyDate === 'string' ? data.dailyDate : utcDateString(nowMs),
              dailyCount: typeof data.dailyCount === 'number' ? data.dailyCount : 0,
              blockedUntilMs: typeof data.blockedUntilMs === 'number' ? data.blockedUntilMs : null,
            }
          : undefined;

      const outcome = evaluateRateWindow(current, config, nowMs);
      if (!outcome.allowed) {
        throw new RateLimitError(source, outcome.retryAfterSec);
      }

      tx.set(
        ref,
        {
          source,
          ...outcome.next,
          updatedAt: Timestamp.fromMillis(nowMs),
        },
        { merge: true },
      );
    });
  } catch (err) {
    if (err instanceof RateLimitError) {
      throw err;
    }
    console.error('[rateLimiter] Firestore transaction failed, falling back to memory:', err);
    const outcome = evaluateRateWindow(memoryFallback.get(source), config, nowMs);
    if (!outcome.allowed) {
      throw new RateLimitError(source, outcome.retryAfterSec);
    }
    memoryFallback.set(source, outcome.next);
  }
}

/** Records an upstream 429 circuit-break window so all instances back off immediately. */
export async function recordRateLimited(source: SourceName, retryAfterSec: number): Promise<void> {
  const nowMs = Date.now();
  const blockedUntilMs = nowMs + retryAfterSec * 1000;
  const db = getAdminDb();

  if (!db) {
    const existing = memoryFallback.get(source);
    memoryFallback.set(source, {
      windowStartMs: existing?.windowStartMs ?? nowMs,
      countInWindow: existing?.countInWindow ?? 0,
      dailyDate: existing?.dailyDate ?? utcDateString(nowMs),
      dailyCount: existing?.dailyCount ?? 0,
      blockedUntilMs,
    });
    return;
  }

  try {
    await db
      .collection('rateLimits')
      .doc(source)
      .set(
        {
          source,
          blockedUntilMs,
          updatedAt: Timestamp.fromMillis(nowMs),
        },
        { merge: true },
      );
  } catch (err) {
    console.error('[rateLimiter] Failed to record rate limit in Firestore:', err);
    const existing = memoryFallback.get(source);
    memoryFallback.set(source, {
      windowStartMs: existing?.windowStartMs ?? nowMs,
      countInWindow: existing?.countInWindow ?? 0,
      dailyDate: existing?.dailyDate ?? utcDateString(nowMs),
      dailyCount: existing?.dailyCount ?? 0,
      blockedUntilMs,
    });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface FetchRetryOptions {
  timeoutMs?: number;
  maxRetries?: number;
}

/** Fetches an upstream URL with distributed rate limiting, timeout, and 429/5xx backoff. */
export async function fetchWithRetry(
  source: SourceName,
  url: string,
  init: RequestInit = {},
  options: FetchRetryOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 6_000;
  const maxRetries = options.maxRetries ?? 2;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await acquireRateLimit(source);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (response.status === 429) {
        const retryAfterSec = parseRetryAfterSeconds(response.headers);
        await recordRateLimited(source, retryAfterSec);
        if (retryAfterSec <= 3 && attempt < maxRetries) {
          await sleep(retryAfterSec * 1000);
          continue;
        }
        throw new RateLimitError(source, retryAfterSec);
      }

      if (response.status >= 500 && attempt < maxRetries) {
        const backoffMs = Math.min(2000, 300 * 2 ** attempt) + Math.floor(Math.random() * 150);
        await sleep(backoffMs);
        continue;
      }

      return response;
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw error;
      }
      if (attempt < maxRetries) {
        const backoffMs = Math.min(2000, 300 * 2 ** attempt) + Math.floor(Math.random() * 150);
        await sleep(backoffMs);
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Upstream request failed for ${source}`);
}
