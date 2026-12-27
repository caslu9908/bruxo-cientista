import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { name?: string; areaGroup?: string; color?: string };
    const patch: Record<string, string> = {};
    if (body.name?.trim()) patch.name = body.name.trim();
    if (body.areaGroup?.trim()) patch.area_group = body.areaGroup.trim();
    if (body.color?.trim()) patch.color = body.color.trim();

    if (Object.keys(patch).length > 0) {
      await auth.supabase
        .from('folders')
        .update(patch)
        .eq('user_id', auth.user.id)
        .eq('id', id);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao atualizar pasta' },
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
    const { id } = await context.params;
    await auth.supabase
      .from('folders')
      .delete()
      .eq('user_id', auth.user.id)
      .eq('id', id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao remover pasta' },
      { status: 500 }
    );
  }
}
