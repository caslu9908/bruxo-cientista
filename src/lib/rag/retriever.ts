import type { SupabaseClient } from '@supabase/supabase-js';
import { safeJsonParse } from '@/lib/utils';
import type { MethodologyChunkHit } from '@/types';
import { cosineSimilarity, embedText } from './embeddings';
import { ensureDefaultMethodologyIndexed } from './indexer';

function buildWebSearchQuery(input: string): string {
  const words = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 8);
  return words.join(' OR ');
}

export async function retrieveMethodologyContext(
  supabase: SupabaseClient,
  userId: string,
  query: string,
  topK = 6
): Promise<MethodologyChunkHit[]> {
  await ensureDefaultMethodologyIndexed(supabase, userId);

  const { data: allChunks } = await supabase
    .from('methodology_chunks')
    .select('id, filename, chunk_index, page_hint, content, embedding_json')
    .eq('user_id', userId)
    .limit(400);

  if (!allChunks || allChunks.length === 0) return [];

  // 1. Postgres Full-Text Search (Português)
  const ftsScoreMap = new Map<string, number>();
  const wsQuery = buildWebSearchQuery(query);
  if (wsQuery) {
    try {
      const { data: ftsRows } = await supabase
        .from('methodology_chunks')
        .select('id')
        .eq('user_id', userId)
        .textSearch('fts', wsQuery, { type: 'websearch', config: 'portuguese' })
        .limit(20);
      (ftsRows || []).forEach((r, idx) => {
        ftsScoreMap.set(String(r.id), 1 / (20 + idx + 1));
      });
    } catch {
      // ignore invalid syntax
    }
  }

  // 2. Vector similarity (local deterministic 256-dim)
  const { vector: qVec } = await embedText(query, { preferFastLocal: true });
  const vecScored = allChunks
    .map((c) => ({
      id: String(c.id),
      sim: cosineSimilarity(qVec, safeJsonParse<number[]>(c.embedding_json, [])),
    }))
    .sort((a, b) => b.sim - a.sim);

  const vecScoreMap = new Map<string, number>();
  vecScored.slice(0, 20).forEach((item, idx) => {
    vecScoreMap.set(item.id, 1 / (20 + idx + 1) + Math.max(0, item.sim) * 0.05);
  });

  // 3. Reciprocal Rank Fusion
  const hits: MethodologyChunkHit[] = allChunks.map((c) => {
    const id = String(c.id);
    return {
      chunkId: id,
      filename: String(c.filename),
      chunkIndex: Number(c.chunk_index),
      pageHint: c.page_hint ? String(c.page_hint) : null,
      content: String(c.content),
      score: (ftsScoreMap.get(id) ?? 0) + (vecScoreMap.get(id) ?? 0),
    };
  });

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, topK);
}
