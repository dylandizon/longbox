import { describe, expect, it } from 'vitest';
import {
  getMetronAuthHeader,
  mapMetronStatus,
  normalizeMetronCard,
  normalizeMetronDetail,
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
});
