import { NextResponse } from 'next/server';
import { ensureTag, listTags } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const tags = await listTags(auth.supabase, auth.user.id);
    return NextResponse.json({ tags });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar tags' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const body = (await request.json()) as { name?: string; color?: string };
    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json({ error: 'Nome da tag é obrigatório.' }, { status: 400 });
    }
    const tag = await ensureTag(auth.supabase, auth.user.id, name, body.color || '#A46331');
    return NextResponse.json({ tag });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar tag' },
      { status: 500 }
    );
  }
}
