import type { VercelRequest, VercelResponse } from '@vercel/node';

export interface HealthPayload {
  status: 'ok';
  timestamp: string;
  sources: {
    mangadex: boolean;
    metron: boolean;
    anilist: boolean;
  };
}

/** Builds the health check payload from server environment variables. */
export function buildHealthPayload(env: NodeJS.ProcessEnv = process.env): HealthPayload {
  return {
    status: 'ok',
    timestamp: new Date().toISOString(),
    sources: {
      mangadex: true,
      metron: Boolean(env.METRON_API_TOKEN || (env.METRON_USERNAME && env.METRON_PASSWORD)),
      anilist: env.ENABLE_ANILIST === 'true',
    },
  };
}

export default function handler(req: VercelRequest, res: VercelResponse): void {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  res.status(200).json(buildHealthPayload());
}
