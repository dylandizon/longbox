import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { LibraryEntry, LibraryStatus } from '../types/library';
import type { SeriesDetail } from '../types/series';

function toIsoString(value: unknown): string | null {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return null;
}

function docToLibraryEntry(id: string, data: Record<string, unknown>): LibraryEntry {
  return {
    canonicalId: typeof data.canonicalId === 'string' ? data.canonicalId : id,
    source: (data.source as LibraryEntry['source']) ?? 'mangadex',
    libraryStatus: (data.libraryStatus as LibraryStatus) ?? 'reading',
    progress: typeof data.progress === 'number' ? data.progress : 0,
    progressLabel: typeof data.progressLabel === 'string' ? data.progressLabel : null,
    unit: data.unit === 'issue' ? 'issue' : 'chapter',
    title: typeof data.title === 'string' ? data.title : 'Untitled',
    coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : null,
    mediaType: (data.mediaType as LibraryEntry['mediaType']) ?? 'unknown',
    origin: (data.origin as LibraryEntry['origin']) ?? 'unknown',
    publicationStatus: (data.publicationStatus as LibraryEntry['publicationStatus']) ?? 'unknown',
    latestReleaseNumber:
      typeof data.latestReleaseNumber === 'number' ? data.latestReleaseNumber : null,
    latestReleaseLabel:
      typeof data.latestReleaseLabel === 'string' ? data.latestReleaseLabel : null,
    latestReleaseDate: toIsoString(data.latestReleaseDate),
    lastReadAt: toIsoString(data.lastReadAt),
    addedAt: toIsoString(data.addedAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function requireDb() {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }
  return db;
}

function withTimeout<T>(promise: Promise<T>, ms = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          'Timed out connecting to Firestore. Check that Cloud Firestore is created and rules are published.',
        ),
      );
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function subscribeUserLibrary(
  uid: string,
  onChange: (entries: LibraryEntry[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const firestore = requireDb();
  const q = query(collection(firestore, 'users', uid, 'library'), orderBy('updatedAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const entries = snapshot.docs.map((snap) =>
        docToLibraryEntry(snap.id, snap.data() as Record<string, unknown>),
      );
      onChange(entries);
    },
    (err) => {
      onError(err instanceof Error ? err : new Error('Failed to load library.'));
    },
  );
}

export async function getLibraryEntry(
  uid: string,
  canonicalId: string,
): Promise<LibraryEntry | null> {
  const firestore = requireDb();
  const ref = doc(firestore, 'users', uid, 'library', canonicalId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return docToLibraryEntry(snap.id, snap.data() as Record<string, unknown>);
}

export async function addToLibrary(
  uid: string,
  series: SeriesDetail,
  libraryStatus: LibraryStatus = 'reading',
  progress = 0,
): Promise<LibraryEntry> {
  const firestore = requireDb();
  if (!Number.isFinite(progress) || progress < 0) {
    throw new Error('Progress must be 0 or greater.');
  }

  const ref = doc(firestore, 'users', uid, 'library', series.canonicalId);
  const parsedLatest = series.latestReleaseDate ? Date.parse(series.latestReleaseDate) : NaN;
  const latestDate = Number.isFinite(parsedLatest) ? Timestamp.fromMillis(parsedLatest) : null;

  await withTimeout(
    setDoc(ref, {
      canonicalId: series.canonicalId,
      source: series.source,
      libraryStatus,
      progress,
      progressLabel: null,
      unit: series.unit,
      title: series.title.slice(0, 300),
      coverUrl: series.coverUrl,
      mediaType: series.mediaType,
      origin: series.origin,
      publicationStatus: series.status,
      latestReleaseNumber: series.latestReleaseNumber,
      latestReleaseLabel: series.latestReleaseLabel,
      latestReleaseDate: latestDate,
      lastReadAt: progress > 0 ? serverTimestamp() : null,
      addedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  const nowIso = new Date().toISOString();
  return {
    canonicalId: series.canonicalId,
    source: series.source,
    libraryStatus,
    progress,
    progressLabel: null,
    unit: series.unit,
    title: series.title.slice(0, 300),
    coverUrl: series.coverUrl,
    mediaType: series.mediaType,
    origin: series.origin,
    publicationStatus: series.status,
    latestReleaseNumber: series.latestReleaseNumber,
    latestReleaseLabel: series.latestReleaseLabel,
    latestReleaseDate: series.latestReleaseDate,
    lastReadAt: progress > 0 ? nowIso : null,
    addedAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateLibraryStatus(
  uid: string,
  canonicalId: string,
  libraryStatus: LibraryStatus,
): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'users', uid, 'library', canonicalId);
  await withTimeout(
    updateDoc(ref, {
      libraryStatus,
      updatedAt: serverTimestamp(),
    }),
  );
}

export async function updateLibraryProgress(
  uid: string,
  canonicalId: string,
  progress: number,
  progressLabel: string | null = null,
): Promise<void> {
  const firestore = requireDb();
  if (!Number.isFinite(progress) || progress < 0) {
    throw new Error('Progress must be 0 or greater.');
  }

  const ref = doc(firestore, 'users', uid, 'library', canonicalId);
  await withTimeout(
    updateDoc(ref, {
      progress,
      progressLabel,
      lastReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
}

export async function removeFromLibrary(uid: string, canonicalId: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'users', uid, 'library', canonicalId);
  await withTimeout(deleteDoc(ref));
}

export async function syncLibrarySeriesMeta(
  uid: string,
  canonicalId: string,
  series: SeriesDetail,
): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'users', uid, 'library', canonicalId);
  const parsedLatest = series.latestReleaseDate ? Date.parse(series.latestReleaseDate) : NaN;
  const latestDate = Number.isFinite(parsedLatest) ? Timestamp.fromMillis(parsedLatest) : null;

  await withTimeout(
    updateDoc(ref, {
      latestReleaseNumber: series.latestReleaseNumber,
      latestReleaseLabel: series.latestReleaseLabel,
      latestReleaseDate: latestDate,
      publicationStatus: series.status,
      ...(series.coverUrl ? { coverUrl: series.coverUrl } : {}),
    }),
  );
}
