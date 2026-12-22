import { describe, expect, it } from 'vitest';
import { hasReleaseChanged, isAuthorizedCronRequest } from '../api/_lib/cronUtils';

describe('cron utilities', () => {
  it('validates CRON_SECRET Bearer token strictly', () => {
    expect(isAuthorizedCronRequest('Bearer supersecret', 'supersecret')).toBe(true);
    expect(isAuthorizedCronRequest('Bearer wrong', 'supersecret')).toBe(false);
    expect(isAuthorizedCronRequest(undefined, 'supersecret')).toBe(false);
    expect(isAuthorizedCronRequest('Bearer ', '')).toBe(false);
    expect(isAuthorizedCronRequest('Bearer test', undefined)).toBe(false);
  });

  it('detects when release number or label changes', () => {
    expect(hasReleaseChanged(10, '10', 11, '11')).toBe(true);
    expect(hasReleaseChanged(10, '10', 10, '10.5')).toBe(true);
    expect(hasReleaseChanged(10, '10', 10, '10')).toBe(false);
    expect(hasReleaseChanged(null, null, null, null)).toBe(false);
  });
});
