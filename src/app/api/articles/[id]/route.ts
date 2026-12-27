import { NextResponse } from 'next/server';
import {
  ensureTag,
  getArticleById,
  getRawSettings,
  matchesHighImpactJournal,
} from '@/lib/db/queries';
import { DEFAULT_HIGH_IMPACT_JOURNALS } from '@/lib/db/defaults';
import { embedText } from '@/lib/rag/embeddings';
import { requireAuth } from '@/lib/supabase/server';
import { normalizeDoi, safeJsonParse } from '@/lib/utils';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { id } = await context.params;
    const article = await getArticleById(auth.supabase, auth.user.id, id);
    if (!article) {
      return NextResponse.json({ error: 'Artigo não encontrado.' }, { status: 404 });
    }
    return NextResponse.json({ article });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao buscar artigo' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const { id } = await context.params;
    const current = await getArticleById(supabase, user.id, id);
    if (!current) {
      return NextResponse.json({ error: 'Artigo não encontrado.' }, { status: 404 });
    }

    const body = (await request.json()) as {
      title?: string;
      folderId?: string | null;
      authors?: string[];
      year?: number | null;
      journal?: string | null;
      doi?: string | null;
      abstract?: string | null;
      notesMd?: string;
      concepts?: string[];
      tagIds?: string[];
      tagNames?: string[];
    };

    const rawSettings = await getRawSettings(supabase, user.id);
    const hiList = safeJsonParse<string[]>(
      rawSettings.high_impact_journals,
      DEFAULT_HIGH_IMPACT_JOURNALS
    );

    const nextTitle = body.title?.trim() || current.title;
    const nextJournal = body.journal !== undefined ? body.journal : current.journal;
    const nextAbstract = body.abstract !== undefined ? body.abstract : current.abstract;
    const nextNotesMd = body.notesMd !== undefined ? body.notesMd : current.notesMd;
    const nextConcepts = body.concepts !== undefined ? body.concepts : current.concepts;

    const patch: Record<string, unknown> = {
      title: nextTitle,
      folder_id: body.folderId !== undefined ? body.folderId : current.folderId,
      authors_json: body.authors !== undefined ? body.authors : current.authors,
      year: body.year !== undefined ? body.year : current.year,
      journal: nextJournal,
      doi: body.doi !== undefined ? normalizeDoi(body.doi) : current.doi,
      is_high_impact: current.isHighImpact || matchesHighImpactJournal(nextJournal, hiList),
      abstract: nextAbstract,
      notes_md: nextNotesMd,
      concepts_json: nextConcepts,
      updated_at: new Date().toISOString(),
    };

    if (
      body.title !== undefined ||
      body.abstract !== undefined ||
      body.notesMd !== undefined ||
      body.concepts !== undefined
    ) {
      const { vector } = await embedText(
        `${nextTitle}\n${nextConcepts.join(' ')}\n${nextAbstract || ''}\n${nextNotesMd.slice(0, 1500)}`,
        { preferFastLocal: true, rawSettings }
      );
      patch.embedding_json = vector;
    }

    await supabase
      .from('articles')
      .update(patch)
      .eq('user_id', user.id)
      .eq('id', id);

    if (body.tagIds !== undefined || body.tagNames !== undefined) {
      await supabase
        .from('article_tags')
        .delete()
        .eq('article_id', id)
        .eq('user_id', user.id);

      const tagIdsToLink: string[] = [...(body.tagIds || [])];
      if (body.tagNames) {
        for (const name of body.tagNames) {
          if (!name.trim()) continue;
          const t = await ensureTag(supabase, user.id, name.trim());
          tagIdsToLink.push(t.id);
        }
      }
      const uniqueIds = Array.from(new Set(tagIdsToLink));
      if (uniqueIds.length > 0) {
        await supabase.from('article_tags').insert(
          uniqueIds.map((tagId) => ({
            article_id: id,
            tag_id: tagId,
            user_id: user.id,
          }))
        );
      }
    }

    const updated = await getArticleById(supabase, user.id, id);
    return NextResponse.json({ article: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao atualizar artigo' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const { id } = await context.params;
    const current = await getArticleById(supabase, user.id, id);
    if (!current) {
      return NextResponse.json({ error: 'Artigo não encontrado.' }, { status: 404 });
    }

    if (current.pdfPath) {
      await supabase.storage.from('article-pdfs').remove([current.pdfPath]);
    }

    await supabase.from('articles').delete().eq('user_id', user.id).eq('id', id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao excluir artigo' },
      { status: 500 }
    );
  }
}
