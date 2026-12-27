import { NextResponse } from 'next/server';
import { buildKnowledgeGraph } from '@/lib/graph/builder';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const url = new URL(request.url);
    const minSimRaw = Number(url.searchParams.get('minSimilarity') ?? '0.28');
    const minSim = Number.isFinite(minSimRaw)
      ? Math.min(0.95, Math.max(0.05, minSimRaw))
      : 0.28;

    const payload = await buildKnowledgeGraph(auth.supabase, auth.user.id, minSim);
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao montar grafo Smart Connections' },
      { status: 500 }
    );
  }
}
