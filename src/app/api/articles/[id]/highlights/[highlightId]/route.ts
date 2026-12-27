import { NextResponse } from 'next/server';
import { listHighlights } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; highlightId: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { id, highlightId } = await context.params;
    const body = (await request.json()) as { note?: string | null; color?: string };
    const patch: Record<string, unknown> = {};
    if (body.note !== undefined) patch.note = body.note?.trim() || null;
    if (body.color) patch.color = body.color;

    if (Object.keys(patch).length > 0) {
      await auth.supabase
        .from('highlights')
        .update(patch)
        .eq('user_id', auth.user.id)
        .eq('article_id', id)
        .eq('id', highlightId);
    }
    const highlights = await listHighlights(auth.supabase, auth.user.id, id);
    return NextResponse.json({ highlights });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao atualizar grifo' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; highlightId: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { id, highlightId } = await context.params;
    await auth.supabase
      .from('highlights')
      .delete()
      .eq('user_id', auth.user.id)
      .eq('article_id', id)
      .eq('id', highlightId);
    const highlights = await listHighlights(auth.supabase, auth.user.id, id);
    return NextResponse.json({ highlights });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao remover grifo' },
      { status: 500 }
    );
  }
}
