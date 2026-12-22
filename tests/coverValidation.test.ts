import { describe, expect, it } from 'vitest';
import { validateCoverParams } from '../api/_lib/coverValidation';

describe('validateCoverParams', () => {
  const validId = '32d76d19-8a05-430b-9b2e-6d92a22524c1';

  it('accepts valid UUID, safe filename, and optional size', () => {
    expect(validateCoverParams(validId, 'cover.jpg', '256')).toEqual({
      valid: true,
      targetFile: 'cover.jpg.256.jpg',
    });
    expect(validateCoverParams(validId, 'cover.png')).toEqual({
      valid: true,
      targetFile: 'cover.png',
    });
  });

  it('rejects path traversal, invalid UUID, and unsupported sizes', () => {
    expect(validateCoverParams('not-a-uuid', 'cover.jpg').valid).toBe(false);
    expect(validateCoverParams(validId, '../secret.jpg').valid).toBe(false);
    expect(validateCoverParams(validId, 'cover.exe').valid).toBe(false);
    expect(validateCoverParams(validId, 'cover.jpg', '1024').valid).toBe(false);
  });
});
