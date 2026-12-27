import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AiProvider,
  AppSettings,
  Article,
  ChatMessage,
  CriticalAnalysis,
  EmbeddingMode,
  Folder,
  Highlight,
  HighlightRect,
  MethodologyDoc,
  Tag,
} from '@/types';
import { ensureDefaultMethodologyIndexed } from '@/lib/rag/indexer';
import { safeJsonParse } from '@/lib/utils';
import {
  DEFAULT_FOLDERS,
  DEFAULT_HIGH_IMPACT_JOURNALS,
  DEFAULT_SETTINGS,
} from './defaults';

export async function ensureUserSeeded(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const { count: folderCount } = await supabase
    .from('folders')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if ((folderCount ?? 0) === 0) {
    const rows = DEFAULT_FOLDERS.map((f) => ({
      id: f.id,
      user_id: userId,
      name: f.name,
      parent_id: null,
      area_group: f.areaGroup,
      color: f.color,
      sort_order: f.sortOrder,
    }));
    await supabase.from('folders').upsert(rows, { onConflict: 'user_id,id' });
  }

  const { count: settingsCount } = await supabase
    .from('settings')
    .select('key', { count: 'exact', head: true })
    .eq('user_id', userId);

  if ((settingsCount ?? 0) === 0) {
    const sRows = Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({
      user_id: userId,
      key,
      value,
    }));
    await supabase.from('settings').upsert(sRows, { onConflict: 'user_id,key' });
  }

  await ensureDefaultMethodologyIndexed(supabase, userId);
}

export async function listFolders(
  supabase: SupabaseClient,
  userId: string
): Promise<Folder[]> {
  await ensureUserSeeded(supabase, userId);

  const [{ data: folderRows }, { data: artCounts }] = await Promise.all([
    supabase
      .from('folders')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('articles')
      .select('folder_id')
      .eq('user_id', userId),
  ]);

  const counts = new Map<string, number>();
  for (const a of artCounts || []) {
    if (a.folder_id) {
      const fid = String(a.folder_id);
      counts.set(fid, (counts.get(fid) ?? 0) + 1);
    }
  }

  return (folderRows || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    parentId: r.parent_id ? String(r.parent_id) : null,
    areaGroup: String(r.area_group),
    color: String(r.color),
    sortOrder: Number(r.sort_order ?? 0),
    articleCount: counts.get(String(r.id)) ?? 0,
    createdAt: String(r.created_at),
  }));
}

export async function listTags(
  supabase: SupabaseClient,
  userId: string
): Promise<Tag[]> {
  const [{ data: tagRows }, { data: links }] = await Promise.all([
    supabase
      .from('tags')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true }),
    supabase
      .from('article_tags')
      .select('tag_id')
      .eq('user_id', userId),
  ]);

  const counts = new Map<string, number>();
  for (const l of links || []) {
    const tid = String(l.tag_id);
    counts.set(tid, (counts.get(tid) ?? 0) + 1);
  }

  return (tagRows || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    color: String(r.color),
    articleCount: counts.get(String(r.id)) ?? 0,
    createdAt: String(r.created_at),
  }));
}

export async function ensureTag(
  supabase: SupabaseClient,
  userId: string,
  name: string,
  color = '#A46331'
): Promise<Tag> {
  const cleaned = name.trim();
  const { data: existing } = await supabase
    .from('tags')
    .select('*')
    .eq('user_id', userId)
    .ilike('name', cleaned)
    .maybeSingle();

  if (existing) {
    return {
      id: String(existing.id),
      name: String(existing.name),
      color: String(existing.color),
      createdAt: String(existing.created_at),
    };
  }

  const { data: created, error } = await supabase
    .from('tags')
    .insert({ user_id: userId, name: cleaned, color })
    .select('*')
    .single();

  if (error || !created) {
    throw new Error(`Erro ao criar tag: ${error?.message}`);
  }

  return {
    id: String(created.id),
    name: String(created.name),
    color: String(created.color),
    articleCount: 0,
    createdAt: String(created.created_at),
  };
}

function mapArticleRow(
  r: Record<string, unknown>,
  tags: Tag[],
  highlightCount?: number
): Article {
  const pdfPath = r.pdf_path ? String(r.pdf_path) : null;
  const fullText = r.full_text ? String(r.full_text) : null;
  return {
    id: String(r.id),
    folderId: r.folder_id ? String(r.folder_id) : null,
    title: String(r.title),
    authors: safeJsonParse<string[]>(r.authors_json, []),
    year: r.year !== null && r.year !== undefined ? Number(r.year) : null,
    journal: r.journal ? String(r.journal) : null,
    doi: r.doi ? String(r.doi) : null,
    pmid: r.pmid ? String(r.pmid) : null,
    pmcid: r.pmcid ? String(r.pmcid) : null,
    openalexId: r.openalex_id ? String(r.openalex_id) : null,
    studyType: r.study_type ? String(r.study_type) : null,
    evidenceLevel: Number(r.evidence_level ?? 4),
    isHighImpact: Boolean(r.is_high_impact),
    abstract: r.abstract ? String(r.abstract) : null,
    hasPdf: Boolean(pdfPath),
    pdfPath,
    hasFullText: Boolean(fullText && fullText.length > 50),
    concepts: safeJsonParse<string[]>(r.concepts_json, []),
    sourceUrl: r.source_url ? String(r.source_url) : null,
    oaStatus: r.oa_status ? String(r.oa_status) : null,
    notesMd: String(r.notes_md ?? ''),
    notesMdPath: null,
    analysis: safeJsonParse<CriticalAnalysis | null>(r.analysis_json, null),
    analysisMdPath: null,
    divulgacaoMd: r.divulgacao_md ? String(r.divulgacao_md) : null,
    tags,
    highlightCount,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export async function listArticles(
  supabase: SupabaseClient,
  userId: string,
  filters?: { folderId?: string | null; tagId?: string | null; search?: string | null }
): Promise<Article[]> {
  let query = supabase
    .from('articles')
    .select(
      `id, folder_id, title, authors_json, year, journal, doi, pmid, pmcid, openalex_id,
       study_type, evidence_level, is_high_impact, abstract, pdf_path, full_text,
       concepts_json, source_url, oa_status, notes_md, analysis_json, divulgacao_md,
       created_at, updated_at`
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (filters?.folderId && filters.folderId !== 'all') {
    query = query.eq('folder_id', filters.folderId);
  }

  const [{ data: rows }, { data: tagRows }, { data: artTagLinks }, { data: hlRows }] =
    await Promise.all([
      query,
      supabase.from('tags').select('*').eq('user_id', userId),
      supabase.from('article_tags').select('article_id, tag_id').eq('user_id', userId),
      supabase.from('highlights').select('article_id').eq('user_id', userId),
    ]);

  const tagById = new Map<string, Tag>();
  for (const t of tagRows || []) {
    tagById.set(String(t.id), {
      id: String(t.id),
      name: String(t.name),
      color: String(t.color),
      createdAt: String(t.created_at),
    });
  }

  const tagsByArticle = new Map<string, Tag[]>();
  for (const l of artTagLinks || []) {
    const tag = tagById.get(String(l.tag_id));
    if (!tag) continue;
    const aid = String(l.article_id);
    const list = tagsByArticle.get(aid) || [];
    list.push(tag);
    tagsByArticle.set(aid, list);
  }

  const hlCounts = new Map<string, number>();
  for (const h of hlRows || []) {
    const aid = String(h.article_id);
    hlCounts.set(aid, (hlCounts.get(aid) ?? 0) + 1);
  }

  let articles = (rows || []).map((r) =>
    mapArticleRow(
      r as Record<string, unknown>,
      tagsByArticle.get(String(r.id)) || [],
      hlCounts.get(String(r.id)) ?? 0
    )
  );

  if (filters?.tagId) {
    articles = articles.filter((a) => a.tags.some((t) => t.id === filters.tagId));
  }

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    articles = articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.authors.some((au) => au.toLowerCase().includes(q)) ||
        (a.journal || '').toLowerCase().includes(q) ||
        (a.doi || '').toLowerCase().includes(q) ||
        (a.abstract || '').toLowerCase().includes(q) ||
        a.concepts.some((c) => c.toLowerCase().includes(q))
    );
  }

  return articles;
}

export async function getArticleById(
  supabase: SupabaseClient,
  userId: string,
  id: string
): Promise<Article | null> {
  const { data: row } = await supabase
    .from('articles')
    .select(
      `id, folder_id, title, authors_json, year, journal, doi, pmid, pmcid, openalex_id,
       study_type, evidence_level, is_high_impact, abstract, pdf_path, full_text,
       concepts_json, source_url, oa_status, notes_md, analysis_json, divulgacao_md,
       created_at, updated_at`
    )
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle();

  if (!row) return null;

  const [{ data: artTags }, { count: hlCount }] = await Promise.all([
    supabase
      .from('article_tags')
      .select('tags(id, name, color, created_at)')
      .eq('article_id', id)
      .eq('user_id', userId),
    supabase
      .from('highlights')
      .select('id', { count: 'exact', head: true })
      .eq('article_id', id)
      .eq('user_id', userId),
  ]);

  const tags: Tag[] = (artTags || [])
    .map((item) => {
      const t = (item as unknown as { tags?: Record<string, unknown> }).tags;
      if (!t) return null;
      return {
        id: String(t.id),
        name: String(t.name),
        color: String(t.color),
        createdAt: String(t.created_at),
      };
    })
    .filter((t): t is Tag => Boolean(t));

  return mapArticleRow(row as Record<string, unknown>, tags, hlCount ?? 0);
}

export async function getArticleRawText(
  supabase: SupabaseClient,
  userId: string,
  id: string
): Promise<{ fullText: string | null }> {
  const { data } = await supabase
    .from('articles')
    .select('full_text')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle();
  return { fullText: data?.full_text ? String(data.full_text) : null };
}

export async function listHighlights(
  supabase: SupabaseClient,
  userId: string,
  articleId: string
): Promise<Highlight[]> {
  const { data } = await supabase
    .from('highlights')
    .select('*')
    .eq('user_id', userId)
    .eq('article_id', articleId)
    .order('page_number', { ascending: true })
    .order('created_at', { ascending: true });

  return (data || []).map((r) => ({
    id: String(r.id),
    articleId: String(r.article_id),
    pageNumber: Number(r.page_number),
    quote: String(r.quote),
    note: r.note ? String(r.note) : null,
    color: (String(r.color || 'yellow') as Highlight['color']),
    rects: safeJsonParse<HighlightRect[]>(r.rects_json, []),
    createdAt: String(r.created_at),
  }));
}

export async function listMethodologyDocs(
  supabase: SupabaseClient,
  userId: string
): Promise<MethodologyDoc[]> {
  await ensureDefaultMethodologyIndexed(supabase, userId);

  const { data } = await supabase
    .from('methodology_docs')
    .select('*')
    .eq('user_id', userId)
    .order('filename', { ascending: true });

  return (data || []).map((r) => ({
    id: String(r.id),
    filename: String(r.filename),
    filepath: r.storage_path ? String(r.storage_path) : 'Nuvem (base padrão)',
    fileHash: String(r.file_hash),
    mtimeMs: 0,
    charCount: Number(r.char_count ?? 0),
    chunkCount: Number(r.chunk_count ?? 0),
    indexedAt: String(r.indexed_at),
  }));
}

export async function listChatMessages(
  supabase: SupabaseClient,
  userId: string,
  articleId: string | null
): Promise<ChatMessage[]> {
  let query = supabase
    .from('chat_messages')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (articleId) {
    query = query.eq('article_id', articleId);
  } else {
    query = query.is('article_id', null);
  }

  const { data } = await query;
  return (data || []).map((r) => ({
    id: String(r.id),
    articleId: r.article_id ? String(r.article_id) : null,
    role: String(r.role) as 'user' | 'assistant',
    content: String(r.content),
    citedMethodology: safeJsonParse<ChatMessage['citedMethodology']>(
      r.cited_methodology_json,
      []
    ),
    highlightQuote: r.highlight_quote ? String(r.highlight_quote) : null,
    createdAt: String(r.created_at),
  }));
}

export async function getRawSettings(
  supabase: SupabaseClient,
  userId: string
): Promise<Record<string, string>> {
  const { data } = await supabase
    .from('settings')
    .select('key, value')
    .eq('user_id', userId);

  const map: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const row of data || []) {
    map[String(row.key)] = String(row.value);
  }
  return map;
}

export async function getPublicSettings(
  supabase: SupabaseClient,
  userId: string
): Promise<AppSettings> {
  const raw = await getRawSettings(supabase, userId);
  return {
    aiProvider: (raw.ai_provider as AiProvider) || 'anthropic',
    aiModel: raw.ai_model || 'claude-sonnet-4-20250514',
    embeddingMode: (raw.embedding_mode as EmbeddingMode) || 'local',
    embeddingApiProvider: (raw.embedding_api_provider as 'openai' | 'gemini') || 'openai',
    ollamaBaseUrl: raw.ollama_base_url || 'http://localhost:11434',
    unpaywallEmail: raw.unpaywall_email || 'bruxo.cientista@local.app',
    highImpactJournals: safeJsonParse<string[]>(
      raw.high_impact_journals,
      DEFAULT_HIGH_IMPACT_JOURNALS
    ),
    hasAnthropicKey: Boolean(raw.anthropic_api_key || process.env.ANTHROPIC_API_KEY),
    hasOpenaiKey: Boolean(raw.openai_api_key || process.env.OPENAI_API_KEY),
    hasGeminiKey: Boolean(raw.gemini_api_key || process.env.GEMINI_API_KEY),
    envHasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
    envHasOpenaiKey: Boolean(process.env.OPENAI_API_KEY),
    envHasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
  };
}

export async function setSetting(
  supabase: SupabaseClient,
  userId: string,
  key: string,
  value: string
): Promise<void> {
  await supabase
    .from('settings')
    .upsert({ user_id: userId, key, value }, { onConflict: 'user_id,key' });
}

export function getEffectiveApiKeyFromRaw(
  raw: Record<string, string>,
  provider: 'anthropic' | 'openai' | 'gemini'
): string {
  if (provider === 'anthropic') {
    return raw.anthropic_api_key || process.env.ANTHROPIC_API_KEY || '';
  }
  if (provider === 'openai') {
    return raw.openai_api_key || process.env.OPENAI_API_KEY || '';
  }
  return raw.gemini_api_key || process.env.GEMINI_API_KEY || '';
}

export function matchesHighImpactJournal(
  journal: string | null | undefined,
  list: string[] = DEFAULT_HIGH_IMPACT_JOURNALS
): boolean {
  if (!journal) return false;
  const norm = journal.toLowerCase().trim();
  return list.some((entry) => {
    const e = entry.toLowerCase().trim();
    return e && (norm === e || norm.includes(e) || (e.length >= 4 && e === norm.replace(/^the\s+/, '')));
  });
}
