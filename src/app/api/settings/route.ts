import { NextResponse } from 'next/server';
import { getPublicSettings, setSetting } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const settings = await getPublicSettings(auth.supabase, auth.user.id);
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao carregar configurações' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const body = (await request.json()) as {
      aiProvider?: 'anthropic' | 'gemini' | 'openai' | 'ollama';
      aiModel?: string;
      embeddingMode?: 'local' | 'api';
      embeddingApiProvider?: 'openai' | 'gemini';
      ollamaBaseUrl?: string;
      unpaywallEmail?: string;
      highImpactJournals?: string[];
      anthropicApiKey?: string;
      openaiApiKey?: string;
      geminiApiKey?: string;
    };

    const ops: Array<Promise<void>> = [];
    if (body.aiProvider) ops.push(setSetting(supabase, user.id, 'ai_provider', body.aiProvider));
    if (body.aiModel !== undefined) ops.push(setSetting(supabase, user.id, 'ai_model', body.aiModel.trim()));
    if (body.embeddingMode) ops.push(setSetting(supabase, user.id, 'embedding_mode', body.embeddingMode));
    if (body.embeddingApiProvider) {
      ops.push(setSetting(supabase, user.id, 'embedding_api_provider', body.embeddingApiProvider));
    }
    if (body.ollamaBaseUrl !== undefined) {
      ops.push(setSetting(supabase, user.id, 'ollama_base_url', body.ollamaBaseUrl.trim()));
    }
    if (body.unpaywallEmail !== undefined) {
      ops.push(setSetting(supabase, user.id, 'unpaywall_email', body.unpaywallEmail.trim()));
    }
    if (Array.isArray(body.highImpactJournals)) {
      const cleaned = body.highImpactJournals.map((j) => j.trim()).filter(Boolean);
      ops.push(setSetting(supabase, user.id, 'high_impact_journals', JSON.stringify(cleaned)));
    }
    if (body.anthropicApiKey) {
      ops.push(setSetting(supabase, user.id, 'anthropic_api_key', body.anthropicApiKey.trim()));
    }
    if (body.openaiApiKey) {
      ops.push(setSetting(supabase, user.id, 'openai_api_key', body.openaiApiKey.trim()));
    }
    if (body.geminiApiKey) {
      ops.push(setSetting(supabase, user.id, 'gemini_api_key', body.geminiApiKey.trim()));
    }

    await Promise.all(ops);
    const settings = await getPublicSettings(supabase, user.id);
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao salvar configurações' },
      { status: 500 }
    );
  }
}
