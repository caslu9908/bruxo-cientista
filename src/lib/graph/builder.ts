import type { SupabaseClient } from '@supabase/supabase-js';
import { cosineSimilarity } from '@/lib/rag/embeddings';
import { safeJsonParse } from '@/lib/utils';
import type { GraphLink, GraphNode, GraphPayload, HiddenConnection } from '@/types';

// Paleta Preto & Marrom para o Grafo Smart Connections
const TYPE_COLORS = {
  article: '#D4A574', // caramelo claro
  author: '#A46331',  // cobre / marrom médio
  concept: '#E8CBA8', // pergaminho quente
  theme: '#874D22',   // marrom café intenso
};

export async function buildKnowledgeGraph(
  supabase: SupabaseClient,
  userId: string,
  similarityThreshold = 0.28
): Promise<GraphPayload> {
  const [{ data: folders }, { data: articles }, { data: artTags }] = await Promise.all([
    supabase
      .from('folders')
      .select('id, name, area_group, color')
      .eq('user_id', userId),
    supabase
      .from('articles')
      .select(
        'id, folder_id, title, authors_json, year, journal, evidence_level, is_high_impact, concepts_json, embedding_json'
      )
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('article_tags')
      .select('article_id, tags(name)')
      .eq('user_id', userId),
  ]);

  const folderMap = new Map(
    (folders || []).map((f) => [
      String(f.id),
      {
        id: String(f.id),
        name: String(f.name),
        areaGroup: String(f.area_group),
        color: String(f.color || TYPE_COLORS.theme),
      },
    ])
  );

  const tagsByArticle = new Map<string, string[]>();
  for (const r of artTags || []) {
    const t = (r as unknown as { tags?: { name?: string } }).tags;
    if (!t?.name) continue;
    const aid = String(r.article_id);
    const list = tagsByArticle.get(aid) || [];
    list.push(String(t.name));
    tagsByArticle.set(aid, list);
  }

  const nodeMap = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const linkSeen = new Set<string>();

  const addLink = (link: GraphLink) => {
    const key = `${link.source}|${link.target}|${link.type}`;
    if (linkSeen.has(key)) return;
    linkSeen.add(key);
    links.push(link);
  };

  interface ArticleVecEntry {
    id: string;
    title: string;
    themeName: string;
    areaGroup: string;
    concepts: string[];
    vec: number[];
  }
  const vecEntries: ArticleVecEntry[] = [];

  for (const a of articles || []) {
    const id = String(a.id);
    const title = String(a.title);
    const folderId = a.folder_id ? String(a.folder_id) : null;
    const folderInfo = folderId ? folderMap.get(folderId) : null;
    const themeName = folderInfo?.name || 'Sem Tema';
    const areaGroup = folderInfo?.areaGroup || 'Geral';

    const authors = safeJsonParse<string[]>(a.authors_json, []);
    const concepts = safeJsonParse<string[]>(a.concepts_json, []);
    const tags = tagsByArticle.get(id) || [];
    const vec = safeJsonParse<number[]>(a.embedding_json, []);

    const articleNodeId = `article:${id}`;
    nodeMap.set(articleNodeId, {
      id: articleNodeId,
      label: title.length > 52 ? `${title.slice(0, 49)}…` : title,
      type: 'article',
      articleId: id,
      folderId,
      areaGroup,
      val: a.is_high_impact ? 10 : 7,
      color: TYPE_COLORS.article,
      meta: {
        fullTitle: title,
        year: a.year !== null && a.year !== undefined ? Number(a.year) : null,
        journal: a.journal ? String(a.journal) : null,
        evidenceLevel: Number(a.evidence_level ?? 4),
        isHighImpact: Boolean(a.is_high_impact),
        theme: themeName,
      },
    });

    if (folderInfo) {
      const themeNodeId = `theme:${folderInfo.id}`;
      if (!nodeMap.has(themeNodeId)) {
        nodeMap.set(themeNodeId, {
          id: themeNodeId,
          label: folderInfo.name,
          type: 'theme',
          folderId: folderInfo.id,
          areaGroup: folderInfo.areaGroup,
          val: 9,
          color: folderInfo.color || TYPE_COLORS.theme,
        });
      }
      addLink({ source: articleNodeId, target: themeNodeId, type: 'in_theme', weight: 1 });
    }

    for (const author of authors.slice(0, 5)) {
      const norm = author.trim();
      if (!norm) continue;
      const authorNodeId = `author:${norm.toLowerCase()}`;
      if (!nodeMap.has(authorNodeId)) {
        nodeMap.set(authorNodeId, {
          id: authorNodeId,
          label: norm,
          type: 'author',
          val: 4,
          color: TYPE_COLORS.author,
        });
      } else {
        const n = nodeMap.get(authorNodeId)!;
        n.val = Math.min(12, n.val + 1.5);
      }
      addLink({ source: articleNodeId, target: authorNodeId, type: 'authored_by', weight: 0.7 });
    }

    const allConcepts = Array.from(new Set([...concepts, ...tags]));
    for (const concept of allConcepts.slice(0, 8)) {
      const norm = concept.trim();
      if (!norm) continue;
      const conceptNodeId = `concept:${norm.toLowerCase()}`;
      if (!nodeMap.has(conceptNodeId)) {
        nodeMap.set(conceptNodeId, {
          id: conceptNodeId,
          label: norm,
          type: 'concept',
          val: 5,
          color: TYPE_COLORS.concept,
        });
      } else {
        const n = nodeMap.get(conceptNodeId)!;
        n.val = Math.min(13, n.val + 1.5);
      }
      addLink({ source: articleNodeId, target: conceptNodeId, type: 'has_concept', weight: 0.85 });
    }

    vecEntries.push({
      id,
      title,
      themeName,
      areaGroup,
      concepts: allConcepts.map((c) => c.toLowerCase()),
      vec,
    });
  }

  const hiddenConnections: HiddenConnection[] = [];
  for (let i = 0; i < vecEntries.length; i++) {
    for (let j = i + 1; j < vecEntries.length; j++) {
      const A = vecEntries[i];
      const B = vecEntries[j];
      const sim = cosineSimilarity(A.vec, B.vec);
      const shared = A.concepts.filter((c) => B.concepts.includes(c));
      const interdisciplinary = A.themeName !== B.themeName;
      const effectiveSim = Math.min(0.99, sim + shared.length * 0.08);

      if (effectiveSim >= similarityThreshold) {
        addLink({
          source: `article:${A.id}`,
          target: `article:${B.id}`,
          type: 'semantic_link',
          weight: effectiveSim,
          interdisciplinary,
        });
        hiddenConnections.push({
          sourceArticleId: A.id,
          sourceTitle: A.title,
          sourceTheme: A.themeName,
          targetArticleId: B.id,
          targetTitle: B.title,
          targetTheme: B.themeName,
          similarity: Number(effectiveSim.toFixed(2)),
          interdisciplinary,
          sharedConcepts: shared.slice(0, 5),
        });
      }
    }
  }

  hiddenConnections.sort((a, b) => {
    if (a.interdisciplinary !== b.interdisciplinary) return a.interdisciplinary ? -1 : 1;
    return b.similarity - a.similarity;
  });

  const nodes = Array.from(nodeMap.values());
  return {
    nodes,
    links,
    hiddenConnections: hiddenConnections.slice(0, 20),
    stats: {
      articles: nodes.filter((n) => n.type === 'article').length,
      authors: nodes.filter((n) => n.type === 'author').length,
      concepts: nodes.filter((n) => n.type === 'concept').length,
      themes: nodes.filter((n) => n.type === 'theme').length,
      semanticLinks: links.filter((l) => l.type === 'semantic_link').length,
    },
  };
}
