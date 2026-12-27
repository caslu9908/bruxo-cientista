import type { ScientificSearchResult } from '@/types';
import { classifyStudyEvidence, detectConsensusOrg } from './ranker';

function reconstructAbstract(
  invertedIndex: Record<string, number[]> | null | undefined
): string | null {
  if (!invertedIndex) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) words[pos] = word;
  }
  const joined = words.filter(Boolean).join(' ').trim();
  return joined || null;
}

interface OpenAlexWork {
  id?: string;
  doi?: string;
  title?: string;
  publication_year?: number;
  cited_by_count?: number;
  abstract_inverted_index?: Record<string, number[]>;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: {
    source?: { display_name?: string };
    landing_page_url?: string;
    pdf_url?: string;
  };
  best_oa_location?: { pdf_url?: string; landing_page_url?: string };
  open_access?: { is_oa?: boolean; oa_url?: string };
  ids?: { pmid?: string; pmcid?: string };
  concepts?: Array<{ display_name?: string; score?: number }>;
  type?: string;
}

export async function searchOpenAlex(params: {
  query: string;
  limit?: number;
  yearFrom?: number | null;
  yearTo?: number | null;
  openAccessOnly?: boolean;
  mailto?: string;
}): Promise<Array<Omit<ScientificSearchResult, 'qualityScore' | 'key'>>> {
  const limit = Math.min(params.limit ?? 15, 25);
  const mailto = params.mailto || process.env.UNPAYWALL_EMAIL || 'bruxo.cientista@local.app';

  const filters: string[] = [];
  if (params.yearFrom) filters.push(`from_publication_date:${params.yearFrom}-01-01`);
  if (params.yearTo) filters.push(`to_publication_date:${params.yearTo}-12-31`);
  if (params.openAccessOnly) filters.push('is_oa:true');

  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', params.query.trim());
  url.searchParams.set('per-page', String(limit));
  url.searchParams.set('mailto', mailto);
  if (filters.length > 0) url.searchParams.set('filter', filters.join(','));

  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(9000) });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: OpenAlexWork[] };
  return (data.results || [])
    .filter((w) => w.title)
    .map((w) => {
      const title = String(w.title);
      const abstract = reconstructAbstract(w.abstract_inverted_index);
      const authors = (w.authorships || [])
        .map((a) => a.author?.display_name)
        .filter((n): n is string => Boolean(n))
        .slice(0, 12);
      const journal = w.primary_location?.source?.display_name || null;
      const doi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
      const pmid = w.ids?.pmid
        ? w.ids.pmid.replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//i, '').replace(/\/$/, '')
        : null;
      const pmcid = w.ids?.pmcid
        ? w.ids.pmcid.replace(/^https?:\/\/(www\.)?ncbi\.nlm\.nih\.gov\/pmc\/articles\//i, '').replace(/\/$/, '')
        : null;
      const oaPdfUrl =
        w.best_oa_location?.pdf_url || w.primary_location?.pdf_url || null;
      const isOpenAccess = Boolean(w.open_access?.is_oa || oaPdfUrl);
      const { studyType, evidenceLevel } = classifyStudyEvidence(
        title,
        abstract,
        w.type ? [w.type] : []
      );
      const consensusOrg = detectConsensusOrg(title, abstract);
      const concepts = (w.concepts || [])
        .filter((c) => (c.score ?? 0) > 0.3 && c.display_name)
        .map((c) => String(c.display_name))
        .slice(0, 6);

      return {
        sources: ['openalex'],
        title,
        authors,
        year: w.publication_year ?? null,
        journal,
        doi,
        pmid,
        pmcid,
        openalexId: w.id || null,
        abstract,
        studyType,
        evidenceLevel,
        isHighImpact: false,
        consensusOrg,
        citationCount: w.cited_by_count ?? null,
        isOpenAccess,
        oaPdfUrl,
        sourceUrl:
          w.primary_location?.landing_page_url ||
          w.open_access?.oa_url ||
          (doi ? `https://doi.org/${doi}` : null),
        concepts,
      };
    });
}
