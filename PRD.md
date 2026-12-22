# Longbox — Product Requirements Document (PRD)

**Status:** Draft for Review (Phase 1)  
**Target Stack:** React + TypeScript + Vite · Firebase Auth & Firestore (Spark Plan) · Vercel (Hosting & Serverless Functions)  
**Last Updated:** 2026-12-21

---

## 1. Problem, Goals & Non-Goals

### Problem
Readers who follow both Western comics (tracked by issue and volume run) and East Asian comics (manga, manhwa, and manhua tracked by chapter) are forced to split their reading lists across disconnected platforms. Existing trackers suffer from inconsistent status taxonomies, missing new-release indicators across mediums, heavy social feeds, ads, or paywalls.

### Goals
1. **Unified Discovery**: Search across Western comics (Metron) and manga/manhwa/manhua (MangaDex) from one search bar, filterable by media type, origin, and publication status.
2. **Unified Series Detail**: Present a normalized series view with cover art, synopsis, alternative titles, start year, status, latest release, and recent chapters/issues with proper source and scanlation attribution.
3. **Frictionless Personal Library**: Organize series into five statuses (`reading`, `plan_to_read`, `completed`, `on_hold`, `dropped`) and log progress by chapter or issue with a one-tap `+1` action.
4. **Release Awareness**: Surface a clear `"New ch. X"` / `"New #X"` indicator when a newer release is published than the user's current progress, refreshed via a daily automated job.
5. **Mobile-First & Zero-Cost Infrastructure**: Deliver a thumb-friendly, responsive web app that runs within Firebase Spark and Vercel Hobby free-tier limits.

### Non-Goals (Out of Scope for MVP)
- Reading, streaming, or hosting chapter/issue page images.
- Social features (friends, activity feeds, comments, reviews, public profiles).
- Ads, subscriptions, tips, or paid features (required to comply with MangaDex and AniList non-commercial policies).
- Bulk catalog imports or scraping (cache only series that users actively search or track).
- Enabling AniList GraphQL integration (kept strictly **OFF** behind a feature flag until written permission is confirmed).

---

## 2. User Stories

### Discovery & Search
- As a reader, I can search by title across comics, manga, manhwa, and manhua in one place so I don't have to remember which database holds a series.
- As a reader, I can filter search results by **Type** (`Manga`, `Manhwa`, `Manhua`, `Comic`), **Origin** (`JP`, `KR`, `CN`, `TW`, `US`, `UK`, etc.), and **Publication Status** (`Ongoing`, `Completed`, `Hiatus`, `Cancelled`).
- As a reader, if one upstream API is slow, down, or rate-limited, I still see results from the healthy source alongside a non-blocking notice explaining which source was unavailable.

### Series Detail
- As a reader, I can open a series detail page to see its cover, title, alternative titles, synopsis, authors/publisher, start year, status, and recent releases.
- As a reader, I can see proper attribution to MangaDex (and scanlation groups on MangaDex chapter entries) or Metron.
- As a reader, I can add a series to my library or change its status and progress directly from the detail page.

### Library & Progress Tracking
- As a reader, I can view my library grouped by **Reading**, **Plan to Read**, **Completed**, **On Hold**, and **Dropped**.
- As a reader, I can tap `+1` on any library card or detail page to increment my current chapter/issue immediately with optimistic UI feedback.
- As a reader, I can manually enter an exact chapter or issue number (including decimals like `12.5` or special issue labels like `Annual 1`).

### New Release Alerts
- As a reader, I can see a `"New ch. 105"` or `"New #12"` badge on tracked series whenever a newer release exists than my logged progress.
- As a reader, I can filter or sort my Reading list to see series with unread releases first.

### Account & Mobile UX
- As a reader, I can sign in with Google or Email/Password so my library syncs across devices.
- As a reader on mobile, I can navigate with thumb-friendly controls (bottom navigation bar, `>= 44px` tap targets) and use the same clean layout scaled up on desktop.

---

## 3. API Verification & Flagged Conflicts

Before writing route contracts, current official documentation for MangaDex, Metron, AniList, Firebase Spark, and Vercel Hobby was checked. The following constraints and conflicts with the initial brief require explicit architectural handling:

1. **Firestore Native TTL Is Unavailable on the Spark Plan**
   - *Finding*: Official Firebase documentation specifies that Firestore's automatic Time-to-Live (TTL) deletion policy requires the paid **Blaze** plan.
   - *Mitigation*: Implement **application-level TTL** via an `expiresAt` timestamp on `seriesCache` and `searchCache` documents. Server routes check `now < expiresAt` on read and refresh when stale. The daily cron job (`/api/cron/check-releases`) also performs a bounded cleanup pass (e.g., up to 200 expired, untracked cache docs per run) to stay well within the 1 GiB Spark storage limit.

2. **Metron `Series` Status & Cover Art Behavior**
   - *Finding*: Metron's `Series` resource exposes `year_began`, `year_end` (nullable), `series_type` (e.g., Ongoing Series, Limited Series, One-Shot, Trade Paperback, Hardcover), and `issue_count` — it does **not** expose a direct `hiatus` or `cancelled` status enum like MangaDex. Additionally, cover `image` URLs in Metron live primarily on `Issue` resources rather than reliably on `GET /api/series/` list items.
   - *Mitigation*:
     - Derive Metron `status` conservatively (`year_end != null` or `One-Shot` -> `completed`; `year_end == null` and Ongoing/Limited -> `ongoing`; otherwise `unknown`). Never fabricate `hiatus` or `cancelled`.
     - **Do not** fan out N+1 `issue_list` requests during search (which would exhaust Metron's shared 20 req/min limit). Uncached Metron search cards display a clean placeholder/publisher badge; cover art is hydrated from issue #1 or the latest issue when a user opens Series Detail and cached in `seriesCache`.
     - Verify exact `Series` serializer fields against `https://metron.cloud/api/schema/` at M4 kickoff.

3. **Metron Authentication Scheme Transition**
   - *Finding*: Metron has transitioned away from raw username/password HTTP Basic Auth toward revocable API tokens generated in account settings (`Authorization: Token <token>` or `Bearer`), though some docs still reference Basic Auth.
   - *Mitigation*: Verify the exact `Authorization` header scheme against `https://metron.cloud/api/schema/` with the project's Metron account before M4 implementation. Store credentials strictly in Vercel server environment variables (`METRON_API_TOKEN` or `METRON_USERNAME`/`METRON_PASSWORD`).

4. **Alphanumeric Release Numbers Across Both Sources**
   - *Finding*: MangaDex `attributes.chapter` (e.g., `"12.5"`, `""`) and Metron `issue.number` (e.g., `"1"`, `"1.5"`, `"Annual 1"`, `"-1"`) are **strings**, not integers.
   - *Mitigation*: Store both a numeric `progress` / `latestReleaseNumber` (`number | null`, used for `+1` math and `"New release"` comparisons) and an optional string `progressLabel` / `latestReleaseLabel` (`string | null`, used for display when non-numeric).

5. **MangaDex Anti-Abuse & Schema Quirks**
   - *Finding*: MangaDex requires a descriptive, non-spoofed `User-Agent` header and blocks requests carrying a `Via` header. Direct cover hotlinking returns a fallback error image. Persisting through `429` responses triggers automated `403` IP blocks (high risk on shared Vercel egress IPs). Also, `attributes.links` can occasionally serialize as `[]` instead of `{}`.
   - *Mitigation*: Proxy all API calls and cover images through Vercel with a descriptive `User-Agent` (e.g., `Longbox/1.0`), strip/avoid `Via` headers, respect `X-RateLimit-Retry-After` / `Retry-After` via a distributed circuit breaker, defensively parse `links`, and default `contentRating[]` to `safe` and `suggestive`.

6. **AniList Operational Rate Limit & ToS**
   - *Finding*: AniList GraphQL (`https://graphql.anilist.co`) is documented at 90 req/min, operationally throttled to ~30 req/min under load (`x-ratelimit-limit`), strictly non-commercial, and restricts competing tracker services.
   - *Mitigation*: Keep `AniListAdapter` disabled behind `ENABLE_ANILIST=false` (server) and `VITE_ENABLE_ANILIST=false` (client).

7. **Vercel Hobby Cron & Vite SPA Routing**
   - *Finding*: Vercel Hobby allows **once-daily** cron jobs (with platform jitter) and serverless function timeouts up to 300s under Fluid Compute. Since this is a Vite app (not Next.js), serverless endpoints live in `/api/*.ts` with `vercel.json` handling SPA fallback rewrites and cron schedules.

---

## 4. Firestore Data Model

### Collections & Schemas

#### 1. `seriesCache/{canonicalId}`
Canonical ID format: `{source}:{sourceId}` (e.g., `mangadex:32d76d19-8a05-430b-9b2e-6d92a22524c1`, `metron:1234`).  
**Access:** Server write-only (Admin SDK); authenticated/public read-only.

```ts
export type SourceName = 'mangadex' | 'metron' | 'anilist';
export type MediaType = 'manga' | 'manhwa' | 'manhua' | 'comic' | 'unknown';
export type OriginCountry = 'jp' | 'kr' | 'cn' | 'tw' | 'us' | 'uk' | 'other' | 'unknown';
export type PublicationStatus = 'ongoing' | 'completed' | 'hiatus' | 'cancelled' | 'unknown';
export type ProgressUnit = 'chapter' | 'issue';

export interface ReleaseSummary {
  id: string;
  number: number | null;
  label: string | null;
  title: string | null;
  publishedAt: string | null; // ISO-8601
  language: string | null;
  scanlationGroups?: Array<{ id: string; name: string }>;
  externalUrl?: string | null;
}

export interface SeriesCacheDoc {
  canonicalId: string;
  source: SourceName;
  sourceId: string;
  title: string;
  altTitles: string[];
  description: string | null;
  mediaType: MediaType;
  origin: OriginCountry;
  status: PublicationStatus;
  unit: ProgressUnit;
  startYear: number | null;
  endYear: number | null;
  publisher: string | null;
  authors: string[];
  tags: string[];
  coverUrl: string | null; // Proxied path for MangaDex, direct URL for Metron
  externalIds: Record<string, string>; // e.g., { al: "100280", mal: "103851", cv_id: "..." }
  sourceUrl: string;
  latestReleaseNumber: number | null;
  latestReleaseLabel: string | null;
  latestReleaseDate: FirebaseFirestore.Timestamp | null;
  recentReleases: ReleaseSummary[]; // Capped to latest 20
  fetchedAt: FirebaseFirestore.Timestamp;
  expiresAt: FirebaseFirestore.Timestamp;
}
```

**Application-Level TTL Policy:**
| `status` | Detail Cache TTL | Cron Refresh Interval (Tracked) |
|---|---|---|
| `ongoing`, `unknown` | 6 hours | 24 hours |
| `hiatus` | 24 hours | 24 hours |
| `completed`, `cancelled` | 7 days | Skipped by cron |

#### 2. `searchCache/{queryHash}`
Key: SHA-256 hash of normalized `(q, type, origin, status, sources, page, limit)`.  
**Access:** Server-only read/write (Admin SDK). Protects Metron's shared 20 req/min and 5,000/day budget.

```ts
export interface SearchCacheDoc {
  queryHash: string;
  results: SeriesCard[];
  partialErrors: SourceError[];
  fetchedAt: FirebaseFirestore.Timestamp;
  expiresAt: FirebaseFirestore.Timestamp; // TTL: 15 minutes
}
```

#### 3. `users/{uid}`
**Access:** Owner read/write only.
```ts
export interface UserProfileDoc {
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  preferences: {
    defaultLanguage: string; // default: "en"
  };
  createdAt: FirebaseFirestore.Timestamp;
  updatedAt: FirebaseFirestore.Timestamp;
}
```

#### 4. `users/{uid}/library/{canonicalId}`
**Access:** Owner read/write only (with Security Rules validation on status enum and non-negative numeric progress).
```ts
export type LibraryStatus =
  | 'reading'
  | 'plan_to_read'
  | 'completed'
  | 'on_hold'
  | 'dropped';

export interface LibraryEntryDoc {
  canonicalId: string;
  source: SourceName;
  libraryStatus: LibraryStatus;
  progress: number; // default: 0
  progressLabel: string | null;
  unit: ProgressUnit;
  // Denormalized display fields to render library in 1 query
  title: string;
  coverUrl: string | null;
  mediaType: MediaType;
  origin: OriginCountry;
  publicationStatus: PublicationStatus;
  // Release tracking (synced from seriesCache on add & by daily cron)
  latestReleaseNumber: number | null;
  latestReleaseLabel: string | null;
  latestReleaseDate: FirebaseFirestore.Timestamp | null;
  lastReadAt: FirebaseFirestore.Timestamp | null;
  addedAt: FirebaseFirestore.Timestamp;
  updatedAt: FirebaseFirestore.Timestamp;
}
```
**"New chapter/issue available" derivation:**  
`latestReleaseNumber !== null && latestReleaseNumber > progress && libraryStatus === 'reading'` (configurable to include `on_hold` if desired).

#### 5. `rateLimits/{source}`
Doc IDs: `mangadex`, `metron`, `anilist`.  
**Access:** Server-only (Admin SDK). Updated inside a Firestore transaction before upstream requests to enforce rate limits and `429 Retry-After` circuit-breaking across all Vercel serverless instances.
```ts
export interface RateLimitDoc {
  source: SourceName;
  windowStartMs: number;
  countInWindow: number;
  dailyDate: string; // UTC "YYYY-MM-DD"
  dailyCount: number;
  blockedUntilMs: number | null; // Set from Retry-After on 429
  updatedAt: FirebaseFirestore.Timestamp;
}
```

#### 6. `cronState/{jobId}`
Doc ID: `check-releases`.  
**Access:** Server-only (Admin SDK). Records `lastRunAt`, `status`, `processedCount`, `updatedCount`, `errorCount`, `cleanedCacheDocs`, and optional `cursor` for safe batching within Vercel timeouts.

### Required Firestore Indexes
1. `users/{uid}/library` (Collection): `(libraryStatus ASC, updatedAt DESC)`
2. `library` (Collection Group, used by Admin SDK cron): `(libraryStatus ASC, publicationStatus ASC)` — allows the daily cron to discover all actively tracked ongoing series without giving clients write access to any shared collection.

### Spark Plan Quota Budget
- **Limits:** 50,000 reads/day · 20,000 writes/day · 20,000 deletes/day · 1 GiB storage · 10 GiB/month egress.
- **Estimated Usage (100 DAU, ~20 tracked series/user):**
  - Client library loads & `+1` updates: ~1,500 reads/day, ~500 writes/day.
  - Search & detail cache hits/misses: ~1,000 reads/day, ~300 writes/day.
  - Daily cron (200 unique ongoing series): ~1,000 reads/day, ~1,000 writes/day, ~200 deletes/day.
  - **Total:** ~3,500 reads/day (7%), ~1,800 writes/day (9%), ~200 deletes/day (1%) — comfortably inside Spark limits.

---

## 5. API Route Contracts & Upstream Reference

### Internal Vercel Serverless Routes (`/api/*`)

#### `GET /api/health`
- **Response `200`:**
  ```json
  {
    "status": "ok",
    "timestamp": "2026-12-21T23:00:00.000Z",
    "sources": {
      "mangadex": true,
      "metron": true,
      "anilist": false
    }
  }
  ```

#### `GET /api/search`
- **Query Params:**
  - `q` (string, required unless filters are provided; trimmed length `2..120`)
  - `type` (`manga | manhwa | manhua | comic`, optional)
  - `origin` (`jp | kr | cn | tw | us | uk | other`, optional)
  - `status` (`ongoing | completed | hiatus | cancelled`, optional)
  - `sources` (comma-separated subset of `mangadex,metron`, optional; defaults to all enabled sources matching `type`)
  - `page` (integer `>= 1`, default `1`)
  - `limit` (integer `1..25`, default `20`)
- **Behavior:**
  1. Validate params (`400` on invalid input).
  2. Compute `queryHash`; check `searchCache/{queryHash}` (`now < expiresAt`). Return cached response if fresh.
  3. Fan out in parallel via `Promise.allSettled` with a 6-second per-adapter timeout and distributed `RateLimiter` check.
  4. Apply post-fetch normalization filters where an upstream API lacks a native filter.
  5. Cache non-empty or partial results in `searchCache` (15-minute TTL) and return.
- **Response `200`:**
  ```json
  {
    "results": [ /* SeriesCard[] */ ],
    "partialErrors": [
      { "source": "metron", "code": "RATE_LIMITED", "message": "Metron rate limit reached; showing MangaDex results.", "retryAfterSec": 45 }
    ],
    "page": 1,
    "hasMore": true,
    "cached": false
  }
  ```

#### `GET /api/series/[canonicalId]`
- **Path Param:** `canonicalId` matching `^(mangadex|metron):[a-zA-Z0-9-]+$` (`400` otherwise).
- **Behavior:**
  1. Read `seriesCache/{canonicalId}`. If present and `now < expiresAt`, return `200 { series, cached: true, stale: false }`.
  2. Otherwise acquire distributed rate-limit token, fetch series metadata + latest 20 releases from upstream adapter, normalize, write `seriesCache/{canonicalId}`, and return `200 { series, cached: false, stale: false }`.
  3. If upstream fails (`429` or `5xx`) and stale cache exists, return `200 { series, cached: true, stale: true, warning: "..." }`. If no cache exists, return `502` or `503` with `Retry-After` if available.

#### `GET /api/cover/mangadex/[mangaId]/[fileName]`
- **Path Params:** `mangaId` (UUID v4 regex), `fileName` (`^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$`). Optional `?size=256|512` (maps to `.256.jpg` or `.512.jpg`).
- **Behavior:**
  1. Strictly validate params (`400` on mismatch) to prevent SSRF/path traversal.
  2. Fetch `https://uploads.mangadex.org/covers/${mangaId}/${targetFile}` with `User-Agent: Longbox/1.0`, no `Via` header, 8s timeout, 5 MB max size, and `Content-Type: image/*` verification.
  3. Stream binary response with `Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400`.

#### `GET /api/cron/check-releases`
- **Auth:** Requires `Authorization: Bearer ${process.env.CRON_SECRET}` (`401` otherwise).
- **Schedule:** Daily via `vercel.json` (`"0 6 * * *"`).
- **Behavior:**
  1. Query `collectionGroup('library')` where `libraryStatus` in `['reading', 'on_hold']` and `publicationStatus` in `['ongoing', 'unknown']`. Deduplicate `canonicalId`s.
  2. Respect per-run upstream budgets (cap Metron checks per run to preserve daily user search quota; pause immediately on `429`).
  3. Fetch latest chapter/issue per due series (`now >= expiresAt` or > 20h since `fetchedAt`).
  4. Update `seriesCache/{canonicalId}` and batch-update `latestReleaseNumber`, `latestReleaseLabel`, `latestReleaseDate` on matching `users/{uid}/library/{canonicalId}` documents.
  5. Delete up to 200 expired, untracked `seriesCache` and `searchCache` documents.
  6. Update `cronState/check-releases`.
- **Response `200`:**
  ```json
  {
    "checked": 42,
    "updated": 7,
    "cleanedCacheDocs": 18,
    "errors": 0,
    "skippedDueToRateLimit": false
  }
  ```

### Verified Upstream Endpoints Reference

| Source | Base URL | Endpoints Used | Auth & Headers | Rate Limits |
|---|---|---|---|---|
| **MangaDex** | `https://api.mangadex.org` | `GET /manga`<br>`GET /manga/{id}`<br>`GET /manga/{id}/feed`<br>`GET /manga/{id}/aggregate`<br>CDN: `https://uploads.mangadex.org/covers/{id}/{fileName}` | None; mandatory `User-Agent`, no `Via` header | ~5 req/s per IP (`X-RateLimit-Retry-After`) |
| **Metron** | `https://metron.cloud/api` | `GET /api/series/`<br>`GET /api/series/{id}/`<br>`GET /api/series/{id}/issue_list/`<br>`GET /api/issue/`<br>`GET /api/schema/` | Server-side API Token / Basic Auth (`Authorization` header) | 20 req/min, 5,000 req/day shared (`X-RateLimit-*`, `Retry-After`) |
| **AniList** *(OFF)* | `https://graphql.anilist.co` | `POST /` (`Page { media(type: MANGA) }`) | Public read; OAuth for user lists | 30–90 req/min (`x-ratelimit-limit`, `Retry-After`) |

---

## 6. Normalization Table

Every upstream response is mapped through a `SourceAdapter` into one shared `Series` model, preserving `"unknown"` whenever a source does not provide an exact equivalent.

| Shared Field / Enum | Shared Values | MangaDex Mapping | Metron Mapping | AniList Mapping *(Disabled)* |
|---|---|---|---|---|
| `mediaType` | `manga \| manhwa \| manhua \| comic \| unknown` | `originalLanguage`: `ja` -> `manga`, `ko` -> `manhwa`, `zh`/`zh-hk`/`zh-ro` -> `manhua`, else `unknown` | Always `comic` | `countryOfOrigin`: `JP` -> `manga`, `KR` -> `manhwa`, `CN`/`TW` -> `manhua`, else `unknown` (exclude `NOVEL`) |
| `origin` | `jp \| kr \| cn \| tw \| us \| uk \| other \| unknown` | `originalLanguage`: `ja` -> `jp`, `ko` -> `kr`, `zh` -> `cn`, `zh-hk` -> `cn`, other ISO -> `other`, null -> `unknown` | `unknown` (or `us`/`uk` only if publisher country is explicitly known) | `countryOfOrigin`: `JP` -> `jp`, `KR` -> `kr`, `CN` -> `cn`, `TW` -> `tw`, else `unknown` |
| `status` | `ongoing \| completed \| hiatus \| cancelled \| unknown` | `attributes.status`: `ongoing`, `completed`, `hiatus`, `cancelled`, else `unknown` | `year_end != null` or `series_type == One-Shot` -> `completed`; `year_end == null` and Ongoing/Limited -> `ongoing`; else `unknown` | `MediaStatus`: `RELEASING` -> `ongoing`, `FINISHED` -> `completed`, `HIATUS` -> `hiatus`, `CANCELLED` -> `cancelled`, else `unknown` |
| `unit` | `chapter \| issue` | `chapter` | `issue` | `chapter` |
| `title` | `string` | `attributes.title.en` ?? first key in `attributes.title` | `series.name` | `title.english ?? title.romaji ?? title.native` |
| `altTitles` | `string[]` | Values from `attributes.altTitles` objects | `[]` (or aliases if exposed) | `synonyms` + non-primary `title` fields |
| `description` | `string \| null` | `attributes.description.en` ?? first key | `series.desc` | `description` (HTML stripped) |
| `startYear` / `endYear` | `number \| null` | `attributes.year` / `null` | `year_began` / `year_end` | `startDate.year` / `endDate.year` |
| `coverUrl` | `string \| null` | `/api/cover/mangadex/{id}/{fileName}?size=512` | Hydrated from issue `image` URL on detail | `coverImage.large` |
| `latestReleaseNumber` | `number \| null` | Parsed float from latest `feed` chapter or `lastChapter` | Parsed float from latest issue `number` (or `issue_count` fallback) | `chapters` |
| `latestReleaseLabel` | `string \| null` | Raw `attributes.chapter` string | Raw `issue.number` string | `chapters?.toString()` |
| `externalIds` | `Record<string, string>` | `attributes.links` (normalized safely if `[]`) | `{ cv_id, gcd_id }` if present | `{ mal: idMal }` |

---

## 7. Security & Compliance

### Authentication
- Firebase Authentication with **Google OAuth** and **Email/Password**.
- Library reads and writes go directly from the client to Firestore using the Firebase Web SDK, gated by Firestore Security Rules.

### Firestore Security Rules (`firestore.rules`)
- `users/{uid}` and `users/{uid}/library/{canonicalId}`:
  - `allow read, write: if request.auth != null && request.auth.uid == uid;`
  - Write validation: enforce `libraryStatus in ['reading', 'plan_to_read', 'completed', 'on_hold', 'dropped']`, `progress is number && progress >= 0`, `unit in ['chapter', 'issue']`, and string length bounds.
- `seriesCache/{canonicalId}`:
  - `allow read: if true;` (or `request.auth != null`)
  - `allow write: if false;` (written exclusively via Firebase Admin SDK in Vercel functions).
- `searchCache/{id}`, `rateLimits/{id}`, `cronState/{id}`:
  - `allow read, write: if false;` (server Admin SDK only).

### Secrets Management
- **Client (`VITE_*`, safe to expose):** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_ENABLE_ANILIST=false`.
- **Server (Vercel Environment Variables only, never `VITE_*`, never committed):** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `METRON_API_TOKEN` (and/or `METRON_USERNAME`, `METRON_PASSWORD`), `CRON_SECRET`, `ENABLE_ANILIST=false`.

### Proxy & Input Hardening
- Cover proxy enforces UUID v4 + safe filename regexes, restricts upstream host strictly to `uploads.mangadex.org`, validates `Content-Type: image/*`, enforces a 5 MB payload cap, and times out at 8 seconds.

### Attribution & Terms Compliance
- Display visible `"Metadata powered by MangaDex"` and `"Comics data powered by Metron"` attribution in the footer and series detail pages.
- Display scanlation group names (and links where available) alongside MangaDex chapter entries.
- Zero ads, zero monetization, and AniList remains disabled (`ENABLE_ANILIST=false`).

---

## 8. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **Shared Rate Limits (Metron 20/min, 5,000/day)** | High | High | Cache search queries (`searchCache`, 15m TTL) and series (`seriesCache`, 6h–7d TTL); debounce search input (400ms); enforce distributed Firestore `rateLimits` + circuit breaker; never fan out N+1 issue requests in search. |
| **MangaDex Shared Vercel IP `403` Bans** | Medium | High | Strict distributed rate limiter (`<= 4 req/s` safety margin); immediately honor `X-RateLimit-Retry-After` / `Retry-After` on `429` by setting `blockedUntilMs`; send valid `User-Agent` and strip `Via`. |
| **API Terms of Service Violations** | Low | High | Keep AniList OFF until written permission; credit MangaDex, scanlation groups, and Metron; zero ads/payments; no chapter hosting or bulk scraping. |
| **Firebase Spark Quota Exhaustion / No Native TTL** | Medium | Medium | Denormalize display fields into `users/{uid}/library/{canonicalId}` so library loads cost 1 query; application-level `expiresAt` + daily cron cleanup of expired untracked cache docs. |
| **Duplicate Series & Edition Collisions** | High | Low | Comic runs share names (e.g., *Batman* 1940 vs 2016) and manga may appear in both MangaDex and Metron (licensed US print). Show `source` badge, `startYear`, and `publisher` on search cards; store `externalIds` for future cross-source linking without risky auto-merging in MVP. |
| **Firestore `rateLimits` Single-Doc Contention** | Low | Medium | `searchCache` absorbs repeat queries; `RateLimiter` interface is abstracted so it can be swapped to Upstash Redis later without changing adapter code. |

---

## 9. Milestones (M0 – M6)

### M0: Setup and Deploy a Skeleton
- **Scope:** Initialize the Vite + React + TypeScript project, routing, mobile-first shell, linting/testing tooling, Vercel `/api/health` endpoint, and initial deployment.
- **Tasks:**
  - Scaffold Vite React TS app with Tailwind CSS, React Router, ESLint, Prettier, and Vitest.
  - Create responsive mobile-first app shell (bottom nav on mobile, top bar on desktop) with placeholder routes (`/`, `/search`, `/series/:id`, `/login`).
  - Add `/api/health.ts` Vercel serverless function and `vercel.json` (SPA rewrites + API routing).
  - Add `.env.example` documenting all client and server variables without secrets.
  - Connect repo to Vercel and verify preview/production deployment.
- **Acceptance Criteria:**
  - App builds cleanly (`npm run build`), lints with zero errors, and renders the responsive shell on mobile (`375px`) and desktop (`1280px`).
  - `GET /api/health` returns `200 OK` with expected JSON locally and on Vercel.
- **How to Test It:**
  - Run `npm run lint`, `npm run test`, `npm run build`.
  - Visit deployed Vercel URL and `/api/health` in a browser or `curl`.
- **Dependencies:** None.

---

### M1: Auth and Security Rules
- **Scope:** Firebase project setup, Google + Email/Password authentication, protected routes, Firestore Security Rules, and emulator tests.
- **Tasks:**
  - Configure Firebase Web SDK (`src/lib/firebase.ts`) using `VITE_FIREBASE_*` env vars.
  - Build `AuthContext`, Login/Register UI (Google OAuth + Email/Password + sign-out + error handling), and `ProtectedRoute` wrapper for Library.
  - Write `firestore.rules` and `firestore.indexes.json` enforcing owner-only `users/{uid}` and `library`, read-only `seriesCache`, and locked-down `searchCache`/`rateLimits`/`cronState`.
  - Create `users/{uid}` profile doc on first sign-in.
  - Write Firebase Emulator Suite tests for `firestore.rules`.
- **Acceptance Criteria:**
  - Users can sign up/in with Email/Password or Google, persist session on reload, and sign out.
  - Security rule tests pass: cross-user reads/writes are denied; client writes to `seriesCache`, `searchCache`, and `rateLimits` are denied.
- **How to Test It:**
  - Run `firebase emulators:exec` with rule unit tests.
  - Manually sign in with Google and Email/Password in the browser and verify `users/{uid}` creation.
- **Dependencies:** M0.

---

### M2: MangaDex Proxy, Search and Detail
- **Scope:** Normalized `Series` domain model, Firebase Admin SDK, distributed `RateLimiter`, `MangaDexAdapter`, search/detail/cover proxy routes, caching, and Search + Series Detail UI.
- **Tasks:**
  - Define shared TypeScript types (`SeriesCard`, `SeriesDetail`, `SourceAdapter`, enums) in `src/types/` or `shared/`.
  - Set up Firebase Admin SDK helper (`api/_lib/firebaseAdmin.ts`) and Firestore-backed `RateLimiter` (`api/_lib/rateLimiter.ts`) with `429 Retry-After` circuit breaking and exponential backoff.
  - Implement `MangaDexAdapter` (`api/_lib/adapters/mangadex.ts`) with defensive `links` parsing, `originalLanguage` -> `mediaType`/`origin` mapping, and `contentRating[]=safe&contentRating[]=suggestive`.
  - Implement `GET /api/search`, `GET /api/series/[canonicalId]`, and `GET /api/cover/mangadex/[mangaId]/[fileName]` with `seriesCache` and `searchCache` TTL logic.
  - Build Search page (debounced input, `type`/`origin`/`status` filters, loading skeletons, error/empty states) and Series Detail page (cover, metadata, recent 20 chapters with scanlation group & MangaDex attribution).
- **Acceptance Criteria:**
  - Searching `"Berserk"` or `"Solo Leveling"` returns normalized MangaDex results with proxied cover images (`200 OK`, no hotlink fallback).
  - Opening a series detail page caches it in `seriesCache` and displays MangaDex + scanlation group attribution.
  - Repeated identical searches hit `searchCache` without hitting MangaDex.
- **How to Test It:**
  - Unit tests for MangaDex normalizer, `RateLimiter` 429 backoff, and cover proxy param validation.
  - Manual search, filter, and detail navigation on mobile and desktop viewports; verify Network tab shows zero direct `api.mangadex.org` or `uploads.mangadex.org` requests from the browser.
- **Dependencies:** M1.

---

### M3: Library and Progress Tracking
- **Scope:** Personal library persistence in Firestore, status management, one-tap `+1` progress tracking, and manual chapter/issue editing.
- **Tasks:**
  - Build Firestore library service (`src/services/library.ts`) for add, update status, increment progress, set exact progress/label, and remove.
  - Add "Add to Library" / status selector and progress controls to Series Detail page.
  - Build Library page (`/`) with 5 status tabs (`Reading`, `Plan to Read`, `Completed`, `On Hold`, `Dropped`), counts, and mobile-first cards.
  - Implement one-tap `+1` button with optimistic UI updates, rollback on error, and `>= 44px` touch target.
  - Add modal/inline editor for custom numeric progress (including decimals like `12.5`) and optional label.
- **Acceptance Criteria:**
  - Adding a series from Detail places it in the chosen library tab immediately and persists across page reloads.
  - Tapping `+1` increments progress optimistically and updates `updatedAt`/`lastReadAt` in Firestore.
  - All 5 status tabs filter accurately and show clean empty states.
- **How to Test It:**
  - Unit tests for optimistic state/rollback helpers.
  - Manual E2E flow: search -> open detail -> add to Reading -> tap `+1` -> move to On Hold -> edit progress to `12.5` -> remove.
- **Dependencies:** M1, M2.

---

### M4: Metron Integration and Unified Search
- **Scope:** Metron API integration, unified parallel search across MangaDex + Metron, partial-failure resilience, Metron detail/cover hydration, and disabled AniList stub.
- **Tasks:**
  - Inspect `https://metron.cloud/api/schema/` to confirm exact `Authorization` header scheme and `Series`/`Issue` serializer fields.
  - Implement `MetronAdapter` (`api/_lib/adapters/metron.ts`) and configure Metron rate limits (20 req/min, 5,000 req/day shared) in `RateLimiter`.
  - Update `/api/search` to fan out via `Promise.allSettled` across enabled adapters (`MangaDex` + `Metron`), surfacing `partialErrors` if one source fails.
  - Support Metron series detail + issue list (`/api/series/{id}/issue_list/`) and hydrate cover image from issue #1 / latest issue into `seriesCache`.
  - Add non-blocking partial-error banner in Search UI and `"Comics data powered by Metron"` attribution.
  - Add stubbed `AniListAdapter` strictly gated behind `ENABLE_ANILIST=false` (never invoked when false).
- **Acceptance Criteria:**
  - Searching `"Batman"` or `"Saga"` returns Metron comic results alongside any matching MangaDex results, with `source` badge and `startYear`.
  - Simulated failure or `429` on Metron still returns MangaDex results with a clear warning banner (and vice versa).
  - Metron series detail displays issues and tracks progress by `issue` (`+1` increments issue count).
- **How to Test It:**
  - Unit tests for Metron normalizer (`year_began`/`year_end`/`series_type` -> `status`), alphanumeric issue number parsing, and `Promise.allSettled` partial-failure handling.
  - Manual search for mixed queries (`"Spider-Man"`, `"Chainsaw Man"`) and simulated Metron timeout test.
- **Dependencies:** M2, M3.

---

### M5: New Release Checks (Daily Cron)
- **Scope:** Automated daily release checker, library sync, cache cleanup, and `"New chapter/issue available"` UI indicator.
- **Tasks:**
  - Implement `GET /api/cron/check-releases` protected by `CRON_SECRET` and configure daily schedule in `vercel.json`.
  - Query `collectionGroup('library')` for tracked `reading`/`on_hold` ongoing series; check MangaDex and Metron within strict rate budgets.
  - Sync updated `latestReleaseNumber`, `latestReleaseLabel`, and `latestReleaseDate` to `seriesCache` and affected `users/{uid}/library/{canonicalId}` docs.
  - Implement bounded cleanup of expired, untracked `seriesCache` and `searchCache` documents.
  - Render `"New ch. X"` / `"New #X"` badge on Library cards when `latestReleaseNumber > progress`, plus a "New releases" filter/sort toggle.
- **Acceptance Criteria:**
  - Unauthorized requests to `/api/cron/check-releases` return `401`.
  - Authorized cron run updates `seriesCache` and `users/{uid}/library` docs when a newer release exists, and the Library UI displays the badge until the user taps `+1` past it.
- **How to Test It:**
  - Integration test with mocked MangaDex/Metron feeds verifying `latestReleaseNumber` propagation and `401` auth check.
  - Trigger `/api/cron/check-releases` manually with `CRON_SECRET` against test library data (`progress` < latest) and verify badge appears and clears on `+1`.
- **Dependencies:** M3, M4.

---

### M6: Polish, Error States, Tests, Launch
- **Scope:** Accessibility, mobile UX polish, comprehensive test suite, secret/bundle audit, and production launch.
- **Tasks:**
  - Audit all loading skeletons, empty states, offline/network error banners, and `44px` minimum mobile touch targets.
  - Verify keyboard navigation, ARIA labels, and color contrast across light/dark or chosen theme.
  - Expand unit/integration test coverage (adapters, normalizers, rate limiter, security rules, library optimistic updates).
  - Audit `npm run build` output (`dist/`) to confirm zero server secrets (`METRON_*`, `FIREBASE_PRIVATE_KEY`, `CRON_SECRET`) exist in the client bundle.
  - Run Lighthouse mobile audit and complete production Vercel + Firebase deployment checklist.
- **Acceptance Criteria:**
  - All automated tests, linter, and production build pass.
  - Bundle grep confirms zero server secrets in `dist/`.
  - Core user journeys (Auth -> Unified Search -> Detail -> Add to Library -> `+1` -> New Release Badge) verified end-to-end on production mobile & desktop.
- **How to Test It:**
  - Run full test suite (`npm run test`), `npm run lint`, `npm run build`, and Firestore rules tests.
  - Inspect built `dist/assets/*.js` for secret strings; run Lighthouse mobile check on deployed URL.
- **Dependencies:** M5.

---

## 10. Open Questions

Please confirm the following before Phase 2 (M0) begins:

1. **Styling Library:** Are you happy with **Tailwind CSS + Lucide icons**, or do you prefer another UI/CSS library?
2. **Metron Account & Auth:** Do you already have a Metron account/API token ready for M4, and are you good with verifying its OpenAPI schema auth header (`Token` vs `Basic`) at M4 kickoff?
3. **Content Rating Default:** Confirm MVP should default MangaDex search to `safe` and `suggestive` only (excluding `erotica` and `pornographic`).
4. **Release Language Default:** Confirm English (`en`) as the default chapter feed language on MangaDex, with a fallback to the latest available language if no English chapters exist.
5. **New Release Badge Scope:** Should the `"New chapter/issue available"` indicator appear only on `Reading` series, or also on `On Hold`?
6. **App Branding:** Is **Longbox** the final app name (also used in our required `User-Agent` header for MangaDex and Metron)?
