import { describe, expect, it } from 'vitest';
import { parseRetryAfterSeconds, RateLimitError } from '../api/_lib/rateLimiter';

describe('parseRetryAfterSeconds', () => {
  it('parses delta seconds and clamps bounds', () => {
    expect(parseRetryAfterSeconds(new Headers({ 'Retry-After': '12' }))).toBe(12);
    expect(parseRetryAfterSeconds(new Headers({ 'Retry-After': '9999' }))).toBe(300);
    expect(parseRetryAfterSeconds(new Headers())).toBe(5);
  });

  it('parses MangaDex X-RateLimit-Retry-After Unix epoch timestamps', () => {
    const nowMs = 1_700_000_000_000;
    const headers = new Headers({ 'X-RateLimit-Retry-After': '1700000025' });
    expect(parseRetryAfterSeconds(headers, nowMs)).toBe(25);
  });

  it('creates RateLimitError with source and retryAfterSec', () => {
    const err = new RateLimitError('mangadex', 15);
    expect(err.source).toBe('mangadex');
    expect(err.retryAfterSec).toBe(15);
  });
});
