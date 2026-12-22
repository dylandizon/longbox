import type {
  MediaType,
  OriginCountry,
  ProgressUnit,
  PublicationStatus,
  SourceName,
} from './series';

export type LibraryStatus =
  | 'reading'
  | 'plan_to_read'
  | 'completed'
  | 'on_hold'
  | 'dropped';

export const LIBRARY_STATUS_TABS: Array<{ status: LibraryStatus; label: string }> = [
  { status: 'reading', label: 'Reading' },
  { status: 'plan_to_read', label: 'Plan to Read' },
  { status: 'completed', label: 'Completed' },
  { status: 'on_hold', label: 'On Hold' },
  { status: 'dropped', label: 'Dropped' },
];

export interface LibraryEntry {
  canonicalId: string;
  source: SourceName;
  libraryStatus: LibraryStatus;
  progress: number;
  progressLabel: string | null;
  unit: ProgressUnit;
  title: string;
  coverUrl: string | null;
  mediaType: MediaType;
  origin: OriginCountry;
  publicationStatus: PublicationStatus;
  latestReleaseNumber: number | null;
  latestReleaseLabel: string | null;
  latestReleaseDate: string | null;
  lastReadAt: string | null;
  addedAt: string | null;
  updatedAt: string | null;
}

/** Returns true when a Reading series has a newer release than the user's progress. */
export function hasNewRelease(
  entry: Pick<LibraryEntry, 'libraryStatus' | 'latestReleaseNumber' | 'progress'>,
): boolean {
  return (
    entry.libraryStatus === 'reading' &&
    entry.latestReleaseNumber !== null &&
    entry.latestReleaseNumber > entry.progress
  );
}

/** Formats chapter or issue progress for display. */
export function formatProgress(
  unit: ProgressUnit,
  progress: number,
  label?: string | null,
): string {
  const value = label && label.trim().length > 0 ? label : String(progress);
  return unit === 'issue' ? `#${value}` : `Ch. ${value}`;
}

/** Computes the next integer progress value for one-tap +1. */
export function nextIncrementProgress(current: number): number {
  return Math.floor(Math.max(0, current)) + 1;
}

/** Returns a new array with the matching entry's progress incremented optimistically. */
export function applyOptimisticIncrement(
  entries: LibraryEntry[],
  canonicalId: string,
): LibraryEntry[] {
  return entries.map((entry) =>
    entry.canonicalId === canonicalId
      ? {
          ...entry,
          progress: nextIncrementProgress(entry.progress),
          progressLabel: null,
        }
      : entry,
  );
}
