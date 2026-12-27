import type { ScientificSearchResult } from '@/types';
import { classifyStudyEvidence, detectConsensusOrg } from './ranker';

interface S2Paper {
  paperId?: string;
  title?: string;
  abstract?: string | null;
  year?: number | null;
  venue?: string | null;
  citationCount?: number | null;
  isOpenAccess?: boolean;
  openAccessPdf?: { url?: string | null } | null;
  externalIds?: { DOI?: string; PubMed?: string; PubMedCentral?: string };
  authors?: Array<{ name?: string }>;
  url?: string;
  publicationTypes?: string[] | null;
}

export async function searchSemanticScholar(params: {
  query: string;
  limit?: number;
  yearFrom?: number | null;
  yearTo?: number | null;
}): Promise<Array<Omit<ScientificSearchResult, 'qualityScore' | 'key'>>> {
  try {
    const limit = Math.min(params.limit ?? 10, 15);
    const url = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
    url.searchParams.set('query', params.query.trim());
    url.searchParams.set('limit', String(limit));
    url.searchParams.set(
      'fields',
      'title,abstract,year,venue,citationCount,isOpenAccess,openAccessPdf,externalIds,authors,url,publicationTypes'
    );
    if (params.yearFrom || params.yearTo) {
      url.searchParams.set('year', `${params.yearFrom || 1950}-${params.yearTo || 2030}`);
    }

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(6500),
      headers: { Accept: 'application/json' },
    });
    // Gracefully skip on rate limit (429) so main search never fails
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: S2Paper[] };
    const papers = data.data || [];

    return papers
      .filter((p) => p.title)
      .map((p) => {
        const title = String(p.title);
        const abstract = p.abstract || null;
        const pubTypes = p.publicationTypes || [];
        const { studyType, evidenceLevel } = classifyStudyEvidence(title, abstract, pubTypes);
        const consensusOrg = detectConsensusOrg(title, abstract);
        const doi = p.externalIds?.DOI || null;
        const pmid = p.externalIds?.PubMed || null;
        const pmcid = p.externalIds?.PubMedCentral
          ? p.externalIds.PubMedCentral.startsWith('PMC')
            ? p.externalIds.PubMedCentral
            : `PMC${p.externalIds.PubMedCentral}`
          : null;

        return {
          sources: ['semantic_scholar'],
          title,
          authors: (p.authors || [])
            .map((a) => a.name)
            .filter((n): n is string => Boolean(n))
            .slice(0, 12),
          year: p.year ?? null,
          journal: p.venue || null,
          doi,
          pmid,
          pmcid,
          openalexId: null,
          abstract,
          studyType,
          evidenceLevel,
          isHighImpact: false,
          consensusOrg,
          citationCount: p.citationCount ?? null,
          isOpenAccess: Boolean(p.isOpenAccess || p.openAccessPdf?.url),
          oaPdfUrl: p.openAccessPdf?.url || null,
          sourceUrl: p.url || (doi ? `https://doi.org/${doi}` : null),
          concepts: [],
        };
      });
  } catch {
    return [];
  }
}
