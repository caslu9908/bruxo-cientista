import { NextResponse } from 'next/server';
import {
  generateCriticalAnalysis,
  generateDivulgacaoMode,
} from '@/lib/ai/critical-analysis';
import { MissingApiKeyError } from '@/lib/ai/providers';
import {
  getArticleById,
  getArticleRawText,
  getRawSettings,
} from '@/lib/db/queries';
import { embedText } from '@/lib/rag/embeddings';
import { retrieveMethodologyContext } from '@/lib/rag/retriever';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const { id } = await context.params;
    const article = await getArticleById(supabase, user.id, id);
    if (!article) {
      return NextResponse.json({ error: 'Artigo não encontrado.' }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      mode?: 'analysis' | 'divulgacao';
    };

    const [rawSettings, { fullText }, methodologyHits] = await Promise.all([
      getRawSettings(supabase, user.id),
      getArticleRawText(supabase, user.id, id),
      retrieveMethodologyContext(
        supabase,
        user.id,
        `${article.title} ${article.studyType || ''} metodologia estatística viés PICO tamanho de efeito`,
        4
      ),
    ]);

    if (body.mode === 'divulgacao') {
      const divulgacaoMd = await generateDivulgacaoMode({
        rawSettings,
        article,
        analysis: article.analysis,
        methodologyHits,
      });

      await supabase
        .from('articles')
        .update({ divulgacao_md: divulgacaoMd, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('id', id);

      const updated = await getArticleById(supabase, user.id, id);
      return NextResponse.json({ article: updated, divulgacaoMd });
    }

    const analysis = await generateCriticalAnalysis({
      rawSettings,
      article,
      fullText,
      methodologyHits,
    });

    const nextConcepts = Array.from(
      new Set([...article.concepts, ...analysis.conceitosChave])
    ).slice(0, 10);

    const { vector } = await embedText(
      `${article.title}\n${nextConcepts.join(' ')}\n${article.abstract || ''}\n${analysis.vereditoCritico.sinteseHonesta}`,
      { preferFastLocal: true, rawSettings }
    );

    await supabase
      .from('articles')
      .update({
        analysis_json: analysis,
        concepts_json: nextConcepts,
        embedding_json: vector,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user.id)
      .eq('id', id);

    const updated = await getArticleById(supabase, user.id, id);
    return NextResponse.json({
      article: updated,
      analysis,
      citedMethodology: methodologyHits.map((h) => ({
        filename: h.filename,
        pageHint: h.pageHint,
      })),
    });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json(
        { error: err.message, code: 'MISSING_API_KEY' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao gerar análise crítica' },
      { status: 500 }
    );
  }
}
