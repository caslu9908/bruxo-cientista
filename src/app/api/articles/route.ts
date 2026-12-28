import { NextResponse } from 'next/server';
import {
  ensureTag,
  getArticleById,
  getRawSettings,
  listArticles,
  matchesHighImpactJournal,
} from '@/lib/db/queries';
import { DEFAULT_HIGH_IMPACT_JOURNALS } from '@/lib/db/defaults';
import { embedText } from '@/lib/rag/embeddings';
import { extractTextFromPdfBuffer } from '@/lib/rag/pdf-extract';
import { classifyStudyEvidence } from '@/lib/scientific-apis/ranker';
import { requireAuth } from '@/lib/supabase/server';
import { normalizeDoi, safeJsonParse } from '@/lib/utils';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const url = new URL(request.url);
    const articles = await listArticles(auth.supabase, auth.user.id, {
      folderId: url.searchParams.get('folderId'),
      tagId: url.searchParams.get('tagId'),
      search: url.searchParams.get('search'),
    });
    return NextResponse.json({ articles });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar artigos' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const rawSettings = await getRawSettings(supabase, user.id);
    const hiList = safeJsonParse<string[]>(
      rawSettings.high_impact_journals,
      DEFAULT_HIGH_IMPACT_JOURNALS
    );
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'Arquivo PDF não enviado.' }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const articleId = crypto.randomUUID();
      const pdfPath = `${user.id}/${articleId}.pdf`;

      const { error: uploadErr } = await supabase.storage
        .from('article-pdfs')
        .upload(pdfPath, buffer, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (uploadErr) {
        throw new Error(`Erro ao enviar PDF para Supabase Storage: ${uploadErr.message}`);
      }

      const extracted = await extractTextFromPdfBuffer(buffer);
      const fallbackTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      const title =
        String(form.get('title') || '').trim() ||
        extracted.inferredTitle ||
        fallbackTitle ||
        'Artigo sem título';
      const folderIdRaw = String(form.get('folderId') || '').trim();
      const folderId = folderIdRaw && folderIdRaw !== 'all' ? folderIdRaw : null;
      const doi = normalizeDoi(String(form.get('doi') || '')) || extracted.inferredDoi;
      const yearRaw = String(form.get('year') || '').trim();
      const year = yearRaw ? Number(yearRaw) : extracted.inferredYear;
      const journal = String(form.get('journal') || '').trim() || null;
      const abstract =
        String(form.get('abstract') || '').trim() ||
        (extracted.fullText ? extracted.fullText.slice(0, 1200) : null);
      const authorsRaw = String(form.get('authors') || '').trim();
      const authors = authorsRaw
        ? authorsRaw.split(/[,;]/).map((a) => a.trim()).filter(Boolean)
        : [];
      const tagNamesRaw = String(form.get('tags') || '').trim();
      const tagNames = tagNamesRaw
        ? tagNamesRaw.split(',').map((t) => t.trim()).filter(Boolean)
        : [];

      const { studyType, evidenceLevel } = classifyStudyEvidence(
        title,
        extracted.fullText.slice(0, 2000) || abstract
      );
      const { vector } = await embedText(
        `${title}\n${authors.join(' ')}\n${journal || ''}\n${(extracted.fullText || abstract || '').slice(0, 4000)}`,
        { preferFastLocal: true, rawSettings }
      );

      const { error: insertErr } = await supabase.from('articles').insert({
        id: articleId,
        user_id: user.id,
        folder_id: folderId,
        title,
        authors_json: authors,
        year,
        journal,
        doi,
        study_type: studyType,
        evidence_level: evidenceLevel,
        is_high_impact: matchesHighImpactJournal(journal, hiList),
        abstract,
        pdf_path: pdfPath,
        full_text: extracted.fullText || null,
        concepts_json: [],
        oa_status: 'uploaded',
        notes_md: '',
        embedding_json: vector,
      });
      if (insertErr) throw insertErr;

      for (const tn of tagNames) {
        const t = await ensureTag(supabase, user.id, tn);
        await supabase
          .from('article_tags')
          .upsert({ article_id: articleId, tag_id: t.id, user_id: user.id });
      }

      const article = await getArticleById(supabase, user.id, articleId);
      return NextResponse.json({ article }, { status: 201 });
    }

    // JSON creation (suporta upload direto prévio ao Supabase Storage OU metadados sem PDF)
    const body = (await request.json()) as {
      articleId?: string;
      storagePath?: string;
      filename?: string;
      title?: string;
      folderId?: string | null;
      authors?: string[];
      year?: number | null;
      journal?: string | null;
      doi?: string | null;
      abstract?: string | null;
      tags?: string[];
    };

    if (body.storagePath) {
      const storagePath = body.storagePath.trim();
      if (!storagePath.startsWith(`${user.id}/`)) {
        return NextResponse.json({ error: 'Caminho de PDF inválido.' }, { status: 400 });
      }
      const { data: blob, error: dlErr } = await supabase.storage
        .from('article-pdfs')
        .download(storagePath);
      if (dlErr || !blob) {
        throw new Error(`Erro ao ler PDF no Storage: ${dlErr?.message || 'arquivo ausente'}`);
      }
      const buffer = Buffer.from(await blob.arrayBuffer());
      const extracted = await extractTextFromPdfBuffer(buffer);
      const fallbackTitle = (body.filename || 'artigo')
        .replace(/\.pdf$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      const title =
        body.title?.trim() ||
        extracted.inferredTitle ||
        fallbackTitle ||
        'Artigo sem título';
      const folderId = body.folderId && body.folderId !== 'all' ? body.folderId : null;
      const doi = normalizeDoi(body.doi) || extracted.inferredDoi;
      const year = body.year ?? extracted.inferredYear;
      const journal = body.journal?.trim() || null;
      const abstract =
        body.abstract?.trim() ||
        (extracted.fullText ? extracted.fullText.slice(0, 1200) : null);
      const authors = body.authors || [];
      const articleId = body.articleId?.trim() || crypto.randomUUID();

      const { studyType, evidenceLevel } = classifyStudyEvidence(
        title,
        extracted.fullText.slice(0, 2000) || abstract
      );
      const { vector } = await embedText(
        `${title}\n${authors.join(' ')}\n${journal || ''}\n${(extracted.fullText || abstract || '').slice(0, 4000)}`,
        { preferFastLocal: true, rawSettings }
      );

      const { error: insertErr } = await supabase.from('articles').insert({
        id: articleId,
        user_id: user.id,
        folder_id: folderId,
        title,
        authors_json: authors,
        year,
        journal,
        doi,
        study_type: studyType,
        evidence_level: evidenceLevel,
        is_high_impact: matchesHighImpactJournal(journal, hiList),
        abstract,
        pdf_path: storagePath,
        full_text: extracted.fullText || null,
        concepts_json: [],
        oa_status: 'uploaded',
        notes_md: '',
        embedding_json: vector,
      });
      if (insertErr) throw insertErr;

      if (Array.isArray(body.tags)) {
        for (const tn of body.tags) {
          if (!tn.trim()) continue;
          const t = await ensureTag(supabase, user.id, tn);
          await supabase
            .from('article_tags')
            .upsert({ article_id: articleId, tag_id: t.id, user_id: user.id });
        }
      }

      const article = await getArticleById(supabase, user.id, articleId);
      return NextResponse.json({ article }, { status: 201 });
    }

    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json({ error: 'Título é obrigatório.' }, { status: 400 });
    }
    const authors = body.authors || [];
    const journal = body.journal?.trim() || null;
    const doi = normalizeDoi(body.doi);
    const { studyType, evidenceLevel } = classifyStudyEvidence(title, body.abstract || null);
    const { vector } = await embedText(
      `${title}\n${authors.join(' ')}\n${body.abstract || ''}`,
      { preferFastLocal: true, rawSettings }
    );

    const { data: created, error } = await supabase
      .from('articles')
      .insert({
        user_id: user.id,
        folder_id: body.folderId || null,
        title,
        authors_json: authors,
        year: body.year ?? null,
        journal,
        doi,
        study_type: studyType,
        evidence_level: evidenceLevel,
        is_high_impact: matchesHighImpactJournal(journal, hiList),
        abstract: body.abstract || null,
        concepts_json: [],
        notes_md: '',
        embedding_json: vector,
      })
      .select('id')
      .single();

    if (error || !created) throw error;

    const articleId = String(created.id);
    if (Array.isArray(body.tags)) {
      for (const tn of body.tags) {
        if (!tn.trim()) continue;
        const t = await ensureTag(supabase, user.id, tn);
        await supabase
          .from('article_tags')
          .upsert({ article_id: articleId, tag_id: t.id, user_id: user.id });
      }
    }

    const article = await getArticleById(supabase, user.id, articleId);
    return NextResponse.json({ article }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar artigo' },
      { status: 500 }
    );
  }
}
