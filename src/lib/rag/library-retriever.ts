import type { SupabaseClient } from '@supabase/supabase-js';
import { safeJsonParse } from '@/lib/utils';
import type { CriticalAnalysis } from '@/types';
import { cosineSimilarity, embedText } from './embeddings';

export interface LibraryArticleContext {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  journal: string | null;
  studyType: string | null;
  evidenceLevel: number;
  abstract: string | null;
  analysisVerdict: string | null;
  analysisFindings: string | null;
  notesExcerpt: string | null;
  fullTextExcerpt: string | null;
  score: number;
}

export interface LibraryContextResult {
  totalArticles: number;
  catalogSummary: string[];
  relevantArticles: LibraryArticleContext[];
}

function tokenizeQuery(query: string): string[] {
  return query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4)
    .slice(0, 14);
}

export async function retrieveLibraryContext(
  supabase: SupabaseClient,
  userId: string,
  query: string,
  excludeArticleId?: string | null,
  topK = 4
): Promise<LibraryContextResult> {
  const { data: rows } = await supabase
    .from('articles')
    .select(
      `id, title, authors_json, year, journal, study_type, evidence_level,
       abstract, concepts_json, notes_md, analysis_json, full_text, embedding_json`
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(60);

  if (!rows || rows.length === 0) {
    return { totalArticles: 0, catalogSummary: [], relevantArticles: [] };
  }

  const totalArticles = rows.length;
  const catalogSummary = rows.slice(0, 20).map((r) => {
    const year = r.year ? String(r.year) : 's/d';
    const journal = r.journal ? ` · ${String(r.journal)}` : '';
    const type = r.study_type ? ` [${String(r.study_type)}]` : '';
    return `- ${String(r.title)} (${year}${journal})${type}`;
  });

  const candidates = rows.filter((r) => String(r.id) !== (excludeArticleId ?? ''));
  if (candidates.length === 0) {
    return { totalArticles, catalogSummary, relevantArticles: [] };
  }

  const { vector: qVec } = await embedText(query, { preferFastLocal: true });
  const terms = tokenizeQuery(query);

  const scored: LibraryArticleContext[] = candidates.map((r) => {
    const title = String(r.title || '');
    const authors = safeJsonParse<string[]>(r.authors_json, []);
    const concepts = safeJsonParse<string[]>(r.concepts_json, []);
    const abstract = r.abstract ? String(r.abstract) : null;
    const notesMd = r.notes_md ? String(r.notes_md).trim() : '';
    const fullText = r.full_text ? String(r.full_text).trim() : '';
    const analysis = safeJsonParse<CriticalAnalysis | null>(r.analysis_json, null);
    const vec = safeJsonParse<number[]>(r.embedding_json, []);

    const sim = cosineSimilarity(qVec, vec);
    const hay = `${title} ${concepts.join(' ')} ${abstract || ''} ${notesMd}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    let lexicalHits = 0;
    for (const t of terms) {
      if (hay.includes(t)) lexicalHits++;
    }
    const score = Math.max(0, sim) + lexicalHits * 0.12;

    return {
      id: String(r.id),
      title,
      authors,
      year: r.year !== null && r.year !== undefined ? Number(r.year) : null,
      journal: r.journal ? String(r.journal) : null,
      studyType: r.study_type ? String(r.study_type) : null,
      evidenceLevel: Number(r.evidence_level ?? 4),
      abstract: abstract ? abstract.slice(0, 600) : null,
      analysisVerdict: analysis?.vereditoCritico?.sinteseHonesta?.slice(0, 450) ?? null,
      analysisFindings: analysis?.resultadosPrincipais?.achadosChave?.slice(0, 450) ?? null,
      notesExcerpt: notesMd ? notesMd.slice(0, 350) : null,
      fullTextExcerpt: fullText ? fullText.slice(0, 900) : null,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return {
    totalArticles,
    catalogSummary,
    relevantArticles: scored.slice(0, topK),
  };
}
