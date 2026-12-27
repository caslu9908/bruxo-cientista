import { NextResponse } from 'next/server';
import { getArticleById, listHighlights } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';
import type { HighlightRect } from '@/types';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { id } = await context.params;
    const highlights = await listHighlights(auth.supabase, auth.user.id, id);
    return NextResponse.json({ highlights });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar grifos' },
      { status: 500 }
    );
  }
}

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
    const body = (await request.json()) as {
      pageNumber?: number;
      quote?: string;
      note?: string | null;
      color?: 'yellow' | 'green' | 'blue' | 'pink';
      rects?: HighlightRect[];
    };

    const quote = body.quote?.trim();
    if (!quote) {
      return NextResponse.json({ error: 'Trecho grifado é obrigatório.' }, { status: 400 });
    }

    const { data: created, error } = await supabase
      .from('highlights')
      .insert({
        user_id: user.id,
        article_id: id,
        page_number: Number(body.pageNumber ?? 1),
        quote,
        note: body.note?.trim() || null,
        color: body.color || 'yellow',
        rects_json: body.rects || [],
      })
      .select('id')
      .single();

    if (error) throw error;

    const highlights = await listHighlights(supabase, user.id, id);
    return NextResponse.json({
      highlight: highlights.find((h) => h.id === String(created?.id)),
      highlights,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao salvar grifo' },
      { status: 500 }
    );
  }
}
