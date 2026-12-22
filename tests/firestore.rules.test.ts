import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let testEnv: RulesTestEnvironment;

const VALID_LIBRARY_ENTRY = {
  canonicalId: 'mangadex:berserk',
  libraryStatus: 'reading',
  progress: 12,
  unit: 'chapter',
  title: 'Berserk',
};

describe('Firestore Security Rules (Emulator)', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'longbox-rules-test',
      firestore: {
        rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('allows a user to read and write only their own profile and valid library entries', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const bobDb = testEnv.authenticatedContext('bob').firestore();

    await assertSucceeds(setDoc(doc(aliceDb, 'users/alice'), { email: 'alice@example.com' }));
    await assertSucceeds(
      setDoc(doc(aliceDb, 'users/alice/library/mangadex:berserk'), VALID_LIBRARY_ENTRY),
    );
    await assertSucceeds(getDoc(doc(aliceDb, 'users/alice/library/mangadex:berserk')));

    await assertFails(getDoc(doc(bobDb, 'users/alice/library/mangadex:berserk')));
    await assertFails(
      setDoc(doc(bobDb, 'users/alice/library/mangadex:berserk'), VALID_LIBRARY_ENTRY),
    );
  });

  it('rejects invalid library entries (negative progress or bad status)', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();

    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/library/mangadex:berserk'), {
        ...VALID_LIBRARY_ENTRY,
        progress: -1,
      }),
    );

    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/library/mangadex:berserk'), {
        ...VALID_LIBRARY_ENTRY,
        libraryStatus: 'invalid_status',
      }),
    );
  });

  it('allows reads on seriesCache but denies client writes to server-only collections', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seriesCache/mangadex:berserk'), { title: 'Berserk' });
      await setDoc(doc(ctx.firestore(), 'searchCache/abc'), { results: [] });
      await setDoc(doc(ctx.firestore(), 'rateLimits/mangadex'), { dailyCount: 1 });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const aliceDb = testEnv.authenticatedContext('alice').firestore();

    await assertSucceeds(getDoc(doc(anonDb, 'seriesCache/mangadex:berserk')));
    await assertFails(setDoc(doc(aliceDb, 'seriesCache/mangadex:berserk'), { title: 'Hacked' }));

    await assertFails(getDoc(doc(aliceDb, 'searchCache/abc')));
    await assertFails(setDoc(doc(aliceDb, 'searchCache/abc'), { results: [] }));
    await assertFails(getDoc(doc(aliceDb, 'rateLimits/mangadex')));
    await assertFails(setDoc(doc(aliceDb, 'cronState/check-releases'), { ok: true }));
  });
});
