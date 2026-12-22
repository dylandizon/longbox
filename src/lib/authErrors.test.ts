import { describe, expect, it } from 'vitest';
import { formatAuthError } from './authErrors';

describe('formatAuthError', () => {
  it('maps known Firebase Auth error codes to friendly messages', () => {
    expect(formatAuthError({ code: 'auth/invalid-credential' })).toBe(
      'Incorrect email or password.',
    );
    expect(formatAuthError({ code: 'auth/email-already-in-use' })).toBe(
      'An account with that email already exists.',
    );
    expect(formatAuthError({ code: 'auth/popup-closed-by-user' })).toBe(
      'Google sign-in was cancelled.',
    );
  });

  it('falls back to Error message for unknown codes', () => {
    const err = Object.assign(new Error('Custom failure'), { code: 'auth/unknown' });
    expect(formatAuthError(err)).toBe('Custom failure');
  });

  it('returns default message for non-Error values', () => {
    expect(formatAuthError(null)).toBe('Authentication failed. Please try again.');
    expect(formatAuthError('oops')).toBe('Authentication failed. Please try again.');
  });
});
