import { NextResponse } from 'next/server';
import { getEffectiveApiKeyFromRaw, getRawSettings } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface GeminiModelItem {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const url = new URL(request.url);
    const provider = url.searchParams.get('provider') || 'gemini';

    if (provider !== 'gemini') {
      return NextResponse.json({ models: [] });
    }

    const raw = await getRawSettings(auth.supabase, auth.user.id);
    const apiKey = getEffectiveApiKeyFromRaw(raw, 'gemini');
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Configure sua GEMINI_API_KEY primeiro para listar os modelos disponíveis.' },
        { status: 400 }
      );
    }

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: {
        'x-goog-api-key': apiKey,
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Erro ao consultar modelos Gemini (${res.status}): ${errText.slice(0, 220)}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { models?: GeminiModelItem[] };
    const skipRegex = /(embedding|imagen|veo|tts|audio|aqa|robotics|computer-use)/i;

    const filtered = (data.models || [])
      .filter((m) => {
        const id = (m.name || '').replace(/^models\//i, '');
        if (!id || !id.toLowerCase().includes('gemini')) return false;
        if (skipRegex.test(id)) return false;
        return (m.supportedGenerationMethods || []).includes('generateContent');
      })
      .map((m) => ({
        id: String(m.name || '').replace(/^models\//i, ''),
        displayName: String(m.displayName || m.name || '').replace(/^models\//i, ''),
      }));

    // Prioriza modelos flash/pro mais recentes no topo
    const score = (id: string) => {
      let s = 0;
      const verMatch = id.match(/gemini-(\d+(?:\.\d+)?)/i);
      if (verMatch) s += Number(verMatch[1]) * 100;
      if (id.includes('flash')) s += 30;
      if (id.includes('pro')) s += 20;
      if (id.includes('lite')) s -= 15;
      if (id.includes('exp') || id.includes('preview')) s -= 5;
      return s;
    };

    filtered.sort((a, b) => score(b.id) - score(a.id));

    return NextResponse.json({ models: filtered.slice(0, 20) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar modelos' },
      { status: 500 }
    );
  }
}
