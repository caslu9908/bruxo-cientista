import { NextResponse } from 'next/server';
import {
  getArticleById,
  getRawSettings,
  matchesHighImpactJournal,
} from '@/lib/db/queries';
import { DEFAULT_HIGH_IMPACT_JOURNALS } from '@/lib/db/defaults';
import { embedText } from '@/lib/rag/embeddings';
import { extractTextFromPdfBuffer } from '@/lib/rag/pdf-extract';
import { lookupUnpaywall, tryDownloadPdf } from '@/lib/scientific-apis/unpaywall';
import { requireAuth } from '@/lib/supabase/server';
import { normalizeDoi, safeJsonParse } from '@/lib/utils';
import type { ScientificSearchResult } from '@/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const body = (await request.json()) as {
      result: ScientificSearchResult;
      folderId?: string | null;
    };

    const r = body.result;
    if (!r?.title) {
      return NextResponse.json({ error: 'Dados do artigo inválidos.' }, { status: 400 });
    }

    const doi = normalizeDoi(r.doi);

    if (doi) {
      const { data: existing } = await supabase
        .from('articles')
        .select('id')
        .eq('user_id', user.id)
        .ilike('doi', doi)
        .maybeSingle();
      if (existing?.id) {
        const art = await getArticleById(supabase, user.id, String(existing.id));
        return NextResponse.json({
          article: art,
          pdfDownloaded: false,
          alreadyExisted: true,
        });
      }
    }

    const rawSettings = await getRawSettings(supabase, user.id);
    const hiList = safeJsonParse<string[]>(
      rawSettings.high_impact_journals,
      DEFAULT_HIGH_IMPACT_JOURNALS
    );

    let unpaywallPdfUrl: string | null = null;
    let oaStatus: string | null = r.isOpenAccess ? 'oa' : 'closed';
    if (doi) {
      const up = await lookupUnpaywall(doi, rawSettings.unpaywall_email);
      if (up) {
        unpaywallPdfUrl = up.pdfUrl;
        oaStatus = up.oaStatus || (up.isOa ? 'oa' : 'closed');
      }
    }

    const pmcPdfUrl = r.pmcid
      ? `https://pmc.ncbi.nlm.nih.gov/articles/${r.pmcid}/pdf/`
      : null;

    const pdfBuffer = await tryDownloadPdf([unpaywallPdfUrl, pmcPdfUrl, r.oaPdfUrl]);

    const articleId = crypto.randomUUID();
    let pdfPath: string | null = null;
    let fullText: string | null = null;

    if (pdfBuffer) {
      const storagePath = `${user.id}/${articleId}.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from('article-pdfs')
        .upload(storagePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (!uploadErr) {
        pdfPath = storagePath;
        const extracted = await extractTextFromPdfBuffer(pdfBuffer);
        fullText = extracted.fullText || null;
      }
    }

    const { vector } = await embedText(
      `${r.title}\n${r.authors.join(' ')}\n${r.concepts.join(' ')}\n${(fullText || r.abstract || '').slice(0, 4000)}`,
      { preferFastLocal: true, rawSettings }
    );

    const folderId = body.folderId && body.folderId !== 'all' ? body.folderId : null;

    const { error: insertErr } = await supabase.from('articles').insert({
      id: articleId,
      user_id: user.id,
      folder_id: folderId,
      title: r.title,
      authors_json: r.authors || [],
      year: r.year,
      journal: r.journal,
      doi,
      pmid: r.pmid,
      pmcid: r.pmcid,
      openalex_id: r.openalexId,
      study_type: r.studyType,
      evidence_level: r.evidenceLevel,
      is_high_impact: r.isHighImpact || matchesHighImpactJournal(r.journal, hiList),
      abstract: r.abstract,
      pdf_path: pdfPath,
      full_text: fullText,
      concepts_json: r.concepts || [],
      source_url: r.sourceUrl,
      oa_status: oaStatus,
      notes_md: '',
      embedding_json: vector,
    });
    if (insertErr) throw insertErr;

    const article = await getArticleById(supabase, user.id, articleId);
    return NextResponse.json({
      article,
      pdfDownloaded: Boolean(pdfPath),
      alreadyExisted: false,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao importar artigo' },
      { status: 500 }
    );
  }
}
