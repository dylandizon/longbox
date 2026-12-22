import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import type { SourceName } from '../../src/types/series.js';
import { mangaDexAdapter } from '../_lib/adapters/mangadex.js';
import { isMetronConfigured, metronAdapter } from '../_lib/adapters/metron.js';
import { setCachedSeries } from '../_lib/cache.js';
import { hasReleaseChanged, isAuthorizedCronRequest } from '../_lib/cronUtils.js';
import { getAdminDb } from '../_lib/firebaseAdmin.js';
import { RateLimitError } from '../_lib/rateLimiter.js';

export const config = {
  maxDuration: 60,
};

const MAX_MANGADEX_PER_RUN = 40;
const MAX_METRON_PER_RUN = 15;
const CLEANUP_BATCH_LIMIT = 100;

interface TrackedGroup {
  canonicalId: string;
  source: 'mangadex' | 'metron';
  sourceId: string;
  refs: Array<{
    ref: DocumentReference;
    latestReleaseNumber: number | null;
    latestReleaseLabel: string | null;
    publicationStatus: string;
  }>;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const authHeader = Array.isArray(req.headers.authorization)
    ? req.headers.authorization[0]
    : req.headers.authorization;

  if (!isAuthorizedCronRequest(authHeader, process.env.CRON_SECRET)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const db = getAdminDb();
  if (!db) {
    res.status(503).json({ error: 'Firebase Admin SDK is not configured.' });
    return;
  }

  const nowMs = Date.now();
  const snapshot = await db
    .collectionGroup('library')
    .where('libraryStatus', '==', 'reading')
    .where('publicationStatus', 'in', ['ongoing', 'unknown'])
    .get();

  const groups = new Map<string, TrackedGroup>();
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    const canonicalId = typeof data.canonicalId === 'string' ? data.canonicalId : docSnap.id;
    const colonIdx = canonicalId.indexOf(':');
    if (colonIdx === -1) continue;

    const rawSource = canonicalId.slice(0, colonIdx);
    const sourceId = canonicalId.slice(colonIdx + 1);
    if (rawSource !== 'mangadex' && rawSource !== 'metron') continue;
    const source = rawSource;

    const existing = groups.get(canonicalId) ?? {
      canonicalId,
      source,
      sourceId,
      refs: [],
    };
    existing.refs.push({
      ref: docSnap.ref,
      latestReleaseNumber:
        typeof data.latestReleaseNumber === 'number' ? data.latestReleaseNumber : null,
      latestReleaseLabel:
        typeof data.latestReleaseLabel === 'string' ? data.latestReleaseLabel : null,
      publicationStatus:
        typeof data.publicationStatus === 'string' ? data.publicationStatus : 'unknown',
    });
    groups.set(canonicalId, existing);
  }

  let checked = 0;
  let updated = 0;
  let errors = 0;
  let skippedDueToRateLimit = false;

  const perSourceCount: Record<'mangadex' | 'metron', number> = { mangadex: 0, metron: 0 };
  const rateLimitedSources = new Set<SourceName>();

  for (const group of groups.values()) {
    if (rateLimitedSources.has(group.source)) {
      skippedDueToRateLimit = true;
      continue;
    }
    if (group.source === 'mangadex' && perSourceCount.mangadex >= MAX_MANGADEX_PER_RUN) {
      continue;
    }
    if (group.source === 'metron') {
      if (!isMetronConfigured() || perSourceCount.metron >= MAX_METRON_PER_RUN) {
        continue;
      }
    }

    perSourceCount[group.source] += 1;
    checked += 1;

    try {
      const adapter = group.source === 'metron' ? metronAdapter : mangaDexAdapter;
      const detail = await adapter.getSeriesDetail(group.sourceId);
      if (!detail) continue;

      await setCachedSeries(detail);

      const batch = db.batch();
      let batchHasWrites = false;
      const nextDate = detail.latestReleaseDate
        ? Timestamp.fromDate(new Date(detail.latestReleaseDate))
        : null;

      for (const target of group.refs) {
        const releaseChanged = hasReleaseChanged(
          target.latestReleaseNumber,
          target.latestReleaseLabel,
          detail.latestReleaseNumber,
          detail.latestReleaseLabel,
        );
        const statusChanged = target.publicationStatus !== detail.status;

        if (releaseChanged || statusChanged) {
          batch.update(target.ref, {
            latestReleaseNumber: detail.latestReleaseNumber,
            latestReleaseLabel: detail.latestReleaseLabel,
            latestReleaseDate: nextDate,
            publicationStatus: detail.status,
          });
          batchHasWrites = true;
          updated += 1;
        }
      }

      if (batchHasWrites) {
        await batch.commit();
      }
    } catch (error) {
      if (error instanceof RateLimitError) {
        rateLimitedSources.add(group.source);
        skippedDueToRateLimit = true;
      } else {
        errors += 1;
      }
    }
  }

  // Bounded cleanup of expired searchCache and untracked seriesCache docs
  let cleanedCacheDocs = 0;
  const nowTs = Timestamp.fromMillis(nowMs);

  const expiredSearches = await db
    .collection('searchCache')
    .where('expiresAt', '<', nowTs)
    .limit(CLEANUP_BATCH_LIMIT)
    .get();

  if (!expiredSearches.empty) {
    const batch = db.batch();
    for (const docSnap of expiredSearches.docs) {
      batch.delete(docSnap.ref);
      cleanedCacheDocs += 1;
    }
    await batch.commit();
  }

  const expiredSeries = await db
    .collection('seriesCache')
    .where('expiresAt', '<', nowTs)
    .limit(CLEANUP_BATCH_LIMIT)
    .get();

  if (!expiredSeries.empty) {
    const batch = db.batch();
    let hasDeletes = false;
    for (const docSnap of expiredSeries.docs) {
      if (!groups.has(docSnap.id)) {
        batch.delete(docSnap.ref);
        cleanedCacheDocs += 1;
        hasDeletes = true;
      }
    }
    if (hasDeletes) {
      await batch.commit();
    }
  }

  await db.collection('cronState').doc('check-releases').set({
    lastRunAt: Timestamp.fromMillis(nowMs),
    status: skippedDueToRateLimit ? 'partial_rate_limited' : 'ok',
    checked,
    updated,
    cleanedCacheDocs,
    errors,
  });

  res.status(200).json({
    checked,
    updated,
    cleanedCacheDocs,
    errors,
    skippedDueToRateLimit,
  });
}
