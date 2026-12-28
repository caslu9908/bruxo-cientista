import { NextResponse } from 'next/server';
import { listMethodologyDocs } from '@/lib/db/queries';
import { reindexAllMethodologyFromStorage } from '@/lib/rag/indexer';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const body = (await request.json().catch(() => ({}))) as { force?: boolean };
    const stats = await reindexAllMethodologyFromStorage(
      auth.supabase,
      auth.user.id,
      Boolean(body.force)
    );
    const docs = await listMethodologyDocs(auth.supabase, auth.user.id);
    return NextResponse.json({ stats, docs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao reindexar base metodológica' },
      { status: 500 }
    );
  }
}
