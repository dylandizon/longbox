import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MANGADEX_USER_AGENT } from '../../../_lib/adapters/mangadex.js';
import { validateCoverParams } from '../../../_lib/coverValidation.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function paramValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const mangaId = paramValue(req.query.mangaId);
  const fileName = paramValue(req.query.fileName);
  const size = paramValue(req.query.size) || undefined;

  const validation = validateCoverParams(mangaId, fileName, size);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const targetUrl = `https://uploads.mangadex.org/covers/${mangaId}/${validation.targetFile}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': MANGADEX_USER_AGENT,
        Accept: 'image/*',
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.status(upstream.status === 404 ? 404 : 502).json({ error: 'Cover image unavailable.' });
      return;
    }

    const contentType = upstream.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) {
      res.status(502).json({ error: 'Invalid upstream image content type.' });
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      res.status(502).json({ error: 'Cover image exceeded maximum allowed size.' });
      return;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
    res.status(200).send(Buffer.from(arrayBuffer));
  } catch {
    res.status(502).json({ error: 'Failed to proxy cover image.' });
  } finally {
    clearTimeout(timer);
  }
}
