import { normalizeDoi } from '@/lib/utils';

export interface UnpaywallResult {
  isOa: boolean;
  oaStatus: string | null;
  pdfUrl: string | null;
  landingUrl: string | null;
}

export async function lookupUnpaywall(
  rawDoi: string,
  email?: string
): Promise<UnpaywallResult | null> {
  const doi = normalizeDoi(rawDoi);
  if (!doi) return null;

  const mailto = email || process.env.UNPAYWALL_EMAIL || 'bruxo.cientista@local.app';
  const url = `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${encodeURIComponent(mailto)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      is_oa?: boolean;
      oa_status?: string;
      best_oa_location?: {
        url_for_pdf?: string | null;
        url_for_landing_page?: string | null;
      } | null;
      oa_locations?: Array<{ url_for_pdf?: string | null }>;
    };

    const pdfUrl =
      data.best_oa_location?.url_for_pdf ||
      data.oa_locations?.find((l) => l.url_for_pdf)?.url_for_pdf ||
      null;

    return {
      isOa: Boolean(data.is_oa),
      oaStatus: data.oa_status || null,
      pdfUrl,
      landingUrl: data.best_oa_location?.url_for_landing_page || null,
    };
  } catch {
    return null;
  }
}

export async function tryDownloadPdf(
  urls: Array<string | null | undefined>
): Promise<Buffer | null> {
  const uniqueUrls = Array.from(
    new Set(urls.filter((u): u is string => Boolean(u && u.startsWith('http'))))
  );

  for (const url of uniqueUrls) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
        headers: {
          'User-Agent': 'BruxoCientista/1.0 (Academic Research Workspace)',
          Accept: 'application/pdf,application/octet-stream,*/*',
        },
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 500 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
        return buf;
      }
    } catch {
      // try next URL
    }
  }
  return null;
}
