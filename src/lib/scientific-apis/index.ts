import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_HIGH_IMPACT_JOURNALS } from '@/lib/db/defaults';
import { normalizeDoi } from '@/lib/utils';
import type { ScientificSearchResult } from '@/types';
import { searchOpenAlex } from './openalex';
import { searchPubMed } from './pubmed';
import { deduplicateAndRank } from './ranker';
import { searchSemanticScholar } from './semantic-scholar';

export interface SearchFilters {
  query: string;
  limit?: number;
  yearFrom?: number | null;
  yearTo?: number | null;
  evidenceFilter?: 'all' | 'synthesis' | 'rct' | 'consensus';
  highImpactOnly?: boolean;
  openAccessOnly?: boolean;
  highImpactJournals?: string[];
  mailto?: string;
}

export async function searchScientificApis(
  supabase: SupabaseClient,
  userId: string,
  filters: SearchFilters
): Promise<{
  results: ScientificSearchResult[];
  sourcesStatus: Record<string, { ok: boolean; count: number }>;
}> {
  const query = filters.query.trim();
  const limit = filters.limit ?? 15;

  const [pmRes, oaRes, s2Res] = await Promise.allSettled([
    searchPubMed({
      query,
      limit,
      yearFrom: filters.yearFrom,
      yearTo: filters.yearTo,
      highQualityOnly: filters.evidenceFilter === 'synthesis' || filters.evidenceFilter === 'rct',
    }),
    searchOpenAlex({
      query,
      limit,
      yearFrom: filters.yearFrom,
      yearTo: filters.yearTo,
      openAccessOnly: filters.openAccessOnly,
      mailto: filters.mailto,
    }),
    searchSemanticScholar({
      query,
      limit: Math.min(limit, 10),
      yearFrom: filters.yearFrom,
      yearTo: filters.yearTo,
    }),
  ]);

  const pmList = pmRes.status === 'fulfilled' ? pmRes.value : [];
  const oaList = oaRes.status === 'fulfilled' ? oaRes.value : [];
  const s2List = s2Res.status === 'fulfilled' ? s2Res.value : [];

  let ranked = deduplicateAndRank(
    [...pmList, ...oaList, ...s2List],
    filters.highImpactJournals || DEFAULT_HIGH_IMPACT_JOURNALS
  );

  if (filters.evidenceFilter === 'synthesis') {
    ranked = ranked.filter((r) => r.evidenceLevel === 1);
  } else if (filters.evidenceFilter === 'rct') {
    ranked = ranked.filter((r) => r.evidenceLevel <= 2);
  } else if (filters.evidenceFilter === 'consensus') {
    ranked = ranked.filter(
      (r) => Boolean(r.consensusOrg) || r.studyType.toLowerCase().includes('consenso')
    );
  }

  if (filters.highImpactOnly) ranked = ranked.filter((r) => r.isHighImpact);
  if (filters.openAccessOnly) {
    ranked = ranked.filter((r) => r.isOpenAccess || Boolean(r.oaPdfUrl));
  }

  // Mark papers already in Supabase library
  const { data: libRows } = await supabase
    .from('articles')
    .select('id, doi, title')
    .eq('user_id', userId);

  const libByDoi = new Map<string, string>();
  const libByTitle = new Map<string, string>();
  for (const row of libRows || []) {
    const id = String(row.id);
    const d = normalizeDoi(row.doi ? String(row.doi) : null)?.toLowerCase();
    if (d) libByDoi.set(d, id);
    if (row.title) libByTitle.set(String(row.title).toLowerCase().trim(), id);
  }

  ranked = ranked.map((r) => {
    const doiKey = normalizeDoi(r.doi)?.toLowerCase();
    const matchId =
      (doiKey && libByDoi.get(doiKey)) ||
      libByTitle.get(r.title.toLowerCase().trim()) ||
      null;
    return { ...r, alreadyInLibrary: Boolean(matchId), libraryArticleId: matchId };
  });

  return {
    results: ranked.slice(0, 40),
    sourcesStatus: {
      pubmed: { ok: pmRes.status === 'fulfilled', count: pmList.length },
      openalex: { ok: oaRes.status === 'fulfilled', count: oaList.length },
      semantic_scholar: { ok: s2Res.status === 'fulfilled', count: s2List.length },
    },
  };
}
