import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Firestore rules and indexes configuration', () => {
  it('defines owner-only user library rules and server-only cache protections', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

    expect(rules).toContain("rules_version = '2'");
    expect(rules).toContain('match /users/{uid}');
    expect(rules).toContain('match /library/{canonicalId}');
    expect(rules).toContain('isValidLibraryEntry');
    expect(rules).toContain('match /seriesCache/{canonicalId}');
    expect(rules).toContain('match /searchCache/{docId}');
    expect(rules).toContain('match /rateLimits/{docId}');
    expect(rules).toContain('match /cronState/{docId}');
  });

  it('defines required composite indexes for library queries', () => {
    const raw = readFileSync(resolve(process.cwd(), 'firestore.indexes.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      indexes: Array<{ collectionGroup: string; queryScope: string }>;
    };

    expect(Array.isArray(parsed.indexes)).toBe(true);
    expect(parsed.indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ collectionGroup: 'library', queryScope: 'COLLECTION' }),
        expect.objectContaining({ collectionGroup: 'library', queryScope: 'COLLECTION_GROUP' }),
      ]),
    );
  });
});
