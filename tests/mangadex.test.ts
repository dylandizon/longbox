import { describe, expect, it } from 'vitest';
import {
  mapMangaDexMediaType,
  mapMangaDexOrigin,
  mapMangaDexStatus,
  normalizeMangaDexDetail,
  normalizeMangaDexLinks,
  parseReleaseNumber,
  pickFirstVolumeCovers,
} from '../api/_lib/adapters/mangadex';

describe('MangaDex normalizers', () => {
  it('maps originalLanguage to shared mediaType and origin enums', () => {
    expect(mapMangaDexMediaType('ja')).toBe('manga');
    expect(mapMangaDexMediaType('ko')).toBe('manhwa');
    expect(mapMangaDexMediaType('zh-hk')).toBe('manhua');
    expect(mapMangaDexMediaType('fr')).toBe('unknown');

    expect(mapMangaDexOrigin('ja')).toBe('jp');
    expect(mapMangaDexOrigin('ko')).toBe('kr');
    expect(mapMangaDexOrigin('zh')).toBe('cn');
    expect(mapMangaDexOrigin('fr')).toBe('other');
    expect(mapMangaDexOrigin(null)).toBe('unknown');
  });

  it('maps publication status with unknown fallback', () => {
    expect(mapMangaDexStatus('ongoing')).toBe('ongoing');
    expect(mapMangaDexStatus('completed')).toBe('completed');
    expect(mapMangaDexStatus('hiatus')).toBe('hiatus');
    expect(mapMangaDexStatus('cancelled')).toBe('cancelled');
    expect(mapMangaDexStatus('weird')).toBe('unknown');
  });

  it('defensively normalizes links even when MangaDex returns an empty array', () => {
    expect(normalizeMangaDexLinks([])).toEqual({});
    expect(normalizeMangaDexLinks(null)).toEqual({});
    expect(normalizeMangaDexLinks({ al: '100280', mal: 103851 })).toEqual({
      al: '100280',
      mal: '103851',
    });
  });

  it('parses decimal and alphanumeric release numbers', () => {
    expect(parseReleaseNumber('12.5')).toBe(12.5);
    expect(parseReleaseNumber('Annual 2')).toBe(2);
    expect(parseReleaseNumber('')).toBeNull();
  });

  it('normalizes manga detail with proxied cover URL and scanlation groups', () => {
    const detail = normalizeMangaDexDetail(
      {
        id: '11111111-1111-4111-8111-111111111111',
        type: 'manga',
        attributes: {
          title: { en: 'Berserk' },
          originalLanguage: 'ja',
          status: 'ongoing',
          year: 1989,
          links: [],
        },
        relationships: [
          { id: 'c1', type: 'cover_art', attributes: { fileName: 'cover.jpg' } },
          { id: 'a1', type: 'author', attributes: { name: 'Kentaro Miura' } },
        ],
      },
      [
        {
          id: 'ch1',
          type: 'chapter',
          attributes: {
            chapter: '375',
            title: 'Dawn',
            translatedLanguage: 'en',
            publishAt: '2026-01-01T00:00:00Z',
          },
          relationships: [
            { id: 'g1', type: 'scanlation_group', attributes: { name: 'Evil Genius' } },
          ],
        },
      ],
    );

    expect(detail.canonicalId).toBe('mangadex:11111111-1111-4111-8111-111111111111');
    expect(detail.coverUrl).toBe(
      '/api/cover/mangadex/11111111-1111-4111-8111-111111111111/cover.jpg?size=512',
    );
    expect(detail.latestReleaseNumber).toBe(375);
    expect(detail.recentReleases[0]?.scanlationGroups).toEqual([
      { id: 'g1', name: 'Evil Genius' },
    ]);
  });

  it('picks Volume 1 cover over later volumes', () => {
    const covers = pickFirstVolumeCovers([
      {
        id: 'c42',
        type: 'cover_art',
        attributes: { volume: '42', fileName: 'vol42.jpg' },
        relationships: [{ id: 'm1', type: 'manga' }],
      },
      {
        id: 'c1',
        type: 'cover_art',
        attributes: { volume: '1', fileName: 'vol1.jpg' },
        relationships: [{ id: 'm1', type: 'manga' }],
      },
      {
        id: 'c2',
        type: 'cover_art',
        attributes: { volume: '2', fileName: 'vol2.jpg' },
        relationships: [{ id: 'm1', type: 'manga' }],
      },
    ]);

    expect(covers.get('m1')).toBe('vol1.jpg');
  });

  it('prefers higher lastChapter or numeric feed chapter over unnumbered index-0 extras', () => {
    const detail = normalizeMangaDexDetail(
      {
        id: '22222222-2222-4222-8222-222222222222',
        type: 'manga',
        attributes: {
          title: { en: 'Long Manga' },
          originalLanguage: 'ja',
          status: 'completed',
          lastChapter: '200',
        },
      },
      [
        {
          id: 'extra',
          type: 'chapter',
          attributes: { chapter: null, title: 'Afterword' },
        },
        {
          id: 'ch180',
          type: 'chapter',
          attributes: { chapter: '180', title: 'Chapter 180' },
        },
      ],
    );

    expect(detail.latestReleaseNumber).toBe(200);
    expect(detail.latestReleaseLabel).toBe('200');
  });
});
