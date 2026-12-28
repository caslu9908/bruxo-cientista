import { NextResponse } from 'next/server';
import { DEFAULT_HIGH_IMPACT_JOURNALS } from '@/lib/db/defaults';
import { getRawSettings } from '@/lib/db/queries';
import { searchScientificApis } from '@/lib/scientific-apis';
import { requireAuth } from '@/lib/supabase/server';
import { safeJsonParse } from '@/lib/utils';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const body = (await request.json()) as {
      query?: string;
      limit?: number;
      yearFrom?: number | null;
      yearTo?: number | null;
      evidenceFilter?: 'all' | 'synthesis' | 'rct' | 'consensus';
      highImpactOnly?: boolean;
      openAccessOnly?: boolean;
    };

    const query = body.query?.trim();
    if (!query) {
      return NextResponse.json({ error: 'Digite um termo de busca científica.' }, { status: 400 });
    }

    const rawSettings = await getRawSettings(auth.supabase, auth.user.id);
    const highImpactJournals = safeJsonParse<string[]>(
      rawSettings.high_impact_journals,
      DEFAULT_HIGH_IMPACT_JOURNALS
    );

    const data = await searchScientificApis(auth.supabase, auth.user.id, {
      query,
      limit: body.limit ?? 15,
      yearFrom: body.yearFrom ?? null,
      yearTo: body.yearTo ?? null,
      evidenceFilter: body.evidenceFilter ?? 'all',
      highImpactOnly: Boolean(body.highImpactOnly),
      openAccessOnly: Boolean(body.openAccessOnly),
      highImpactJournals,
      mailto: rawSettings.unpaywall_email,
    });

    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro na busca científica' },
      { status: 500 }
    );
  }
}
