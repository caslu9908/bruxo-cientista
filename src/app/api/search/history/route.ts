import { NextResponse } from 'next/server';
import {
  deleteSearchHistoryEntry,
  listSearchHistory,
} from '@/lib/db/search-history';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const history = await listSearchHistory(auth.supabase, auth.user.id);
    return NextResponse.json({ history });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar histórico de buscas' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const history = await deleteSearchHistoryEntry(auth.supabase, auth.user.id, id);
    return NextResponse.json({ history });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao remover item do histórico' },
      { status: 500 }
    );
  }
}
