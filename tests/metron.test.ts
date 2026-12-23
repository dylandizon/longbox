import { describe, expect, it } from 'vitest';
import {
  attachIssueCovers,
  getMetronAuthHeader,
  mapMetronStatus,
  normalizeMetronCard,
  normalizeMetronDetail,
  pickFirstIssueCover,
} from '../api/_lib/adapters/metron';

describe('Metron adapter', () => {
  it('builds Bearer or Basic Authorization header from env', () => {
    expect(getMetronAuthHeader({})).toBeNull();
    expect(getMetronAuthHeader({ METRON_API_TOKEN: 'abc123' })).toBe('Bearer abc123');
    expect(getMetronAuthHeader({ METRON_API_TOKEN: '"Bearer abc123"' })).toBe('Bearer abc123');
    expect(
      getMetronAuthHeader({ METRON_API_TOKEN: 'abc123', METRON_AUTH_SCHEME: 'Token' }),
    ).toBe('Token abc123');
    expect(getMetronAuthHeader({ METRON_USERNAME: 'u', METRON_PASSWORD: 'p' })).toBe(
      `Basic ${Buffer.from('u:p').toString('base64')}`,
    );
  });

  it('derives publication status conservatively', () => {
    expect(mapMetronStatus({ year_end: 2020, series_type: { name: 'Ongoing Series' } })).toBe(
      'completed',
    );
    expect(mapMetronStatus({ year_end: null, series_type: { name: 'One-Shot' } })).toBe('completed');
    expect(mapMetronStatus({ year_end: null, series_type: { name: 'Ongoing Series' } })).toBe(
      'ongoing',
    );
    expect(mapMetronStatus({ year_end: null, series_type: { name: 'Limited Series' } })).toBe(
      'ongoing',
    );
    expect(mapMetronStatus({ status: 'Continuing', year_end: null })).toBe('ongoing');
    expect(mapMetronStatus({ status: 'Complete', year_end: null })).toBe('completed');
    expect(mapMetronStatus({ year_end: null, series_type: null })).toBe('unknown');
  });

  it('normalizes Metron list response using series field when name is absent', () => {
    const card = normalizeMetronCard({
      id: 99,
      series: 'Absolute Batman',
      year_began: 2024,
      status: 'Continuing',
      publisher: { name: 'DC Comics' },
    });

    expect(card.title).toBe('Absolute Batman');
    expect(card.status).toBe('ongoing');
  });

  it('normalizes series card and hydrates cover + alphanumeric issues on detail', () => {
    const card = normalizeMetronCard({
      id: 42,
      name: 'Saga',
      year_began: 2012,
      year_end: null,
      series_type: { name: 'Ongoing Series' },
      publisher: { name: 'Image Comics' },
    });

    expect(card.canonicalId).toBe('metron:42');
    expect(card.mediaType).toBe('comic');
    expect(card.unit).toBe('issue');
    expect(card.publisher).toBe('Image Comics');

    const detail = normalizeMetronDetail(
      {
        id: 42,
        name: 'Saga',
        year_began: 2012,
        series_type: { name: 'Ongoing Series' },
        publisher: { name: 'Image Comics' },
        cv_id: 999,
      },
      [
        {
          id: 1,
          number: '1',
          cover_date: '2012-03-01',
          image: 'https://static.metron.cloud/media/issue/saga-1.jpg',
        },
        {
          id: 2,
          number: 'Annual 1.5',
          store_date: '2024-05-01',
          title: 'Special',
        },
      ],
    );

    expect(detail.coverUrl).toBe('https://static.metron.cloud/media/issue/saga-1.jpg');
    expect(detail.externalIds).toEqual({ cv_id: '999' });
    expect(detail.latestReleaseNumber).toBe(1.5);
    expect(detail.latestReleaseLabel).toBe('Annual 1.5');
  });

  it('hydrates search card covers from issue #1 lookup', () => {
    const cards = [
      normalizeMetronCard({ id: 10, series: 'Batman (2016)', year_began: 2016 }),
      normalizeMetronCard({ id: 20, series: 'Absolute Batman', year_began: 2024 }),
      normalizeMetronCard({
        id: 30,
        series: 'Existing Cover',
        image: 'https://metron.cloud/existing.jpg',
      }),
    ];

    const hydrated = attachIssueCovers(cards, [
      {
        id: 1,
        number: '1',
        image: 'https://metron.cloud/batman-2016-1.jpg',
        series: { name: 'Batman', year_began: 2016 },
      },
      {
        id: 2,
        number: '1',
        image: 'https://metron.cloud/abs-batman-1.jpg',
        series: { id: 20, name: 'Absolute Batman', year_began: 2024 },
      },
      {
        id: 3,
        number: '1',
        image: 'https://metron.cloud/should-not-overwrite.jpg',
        series: { id: 30, name: 'Existing Cover' },
      },
    ]);

    expect(hydrated[0]?.coverUrl).toBe('https://metron.cloud/batman-2016-1.jpg');
    expect(hydrated[1]?.coverUrl).toBe('https://metron.cloud/abs-batman-1.jpg');
    expect(hydrated[2]?.coverUrl).toBe('https://metron.cloud/existing.jpg');
  });

  it('picks Issue #1 cover over later issues on detail', () => {
    const cover = pickFirstIssueCover([
      { id: 50, number: '50', image: 'https://metron.cloud/50.jpg' },
      { id: 1, number: '1', image: 'https://metron.cloud/1.jpg' },
      { id: 2, number: '2', image: 'https://metron.cloud/2.jpg' },
    ]);
    expect(cover).toBe('https://metron.cloud/1.jpg');
  });

  it('uses last-page issues and totalIssueCount for >100 issue series while keeping Issue #1 cover', () => {
    const detail = normalizeMetronDetail(
      { id: 7, name: 'Invincible', year_began: 2003, issue_count: 144 },
      [
        { id: 1, number: '1', image: 'https://metron.cloud/inv-1.jpg' },
        { id: 100, number: '100', image: 'https://metron.cloud/inv-100.jpg' },
        { id: 144, number: '144', image: 'https://metron.cloud/inv-144.jpg' },
      ],
      144,
    );

    expect(detail.coverUrl).toBe('https://metron.cloud/inv-1.jpg');
    expect(detail.latestReleaseNumber).toBe(144);
    expect(detail.latestReleaseLabel).toBe('144');

    const fallbackOnly = normalizeMetronDetail(
      { id: 7, name: 'Invincible', year_began: 2003 },
      [{ id: 100, number: '100' }],
      144,
    );
    expect(fallbackOnly.latestReleaseNumber).toBe(144);
  });
});
