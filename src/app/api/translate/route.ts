import { NextResponse } from 'next/server';
import { generateCompletion, MissingApiKeyError } from '@/lib/ai/providers';
import { getRawSettings } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface TranslateItemInput {
  id: string;
  title: string;
  abstract?: string | null;
}

interface TranslatedEntry {
  titlePt: string;
  abstractPt: string | null;
}

function extractJsonArrayOrObject(raw: string): unknown {
  const fenced = raw.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('A resposta da IA não retornou um JSON válido para tradução.');
  }
  const slice = candidate.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    const cleaned = slice
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(cleaned);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const body = (await request.json()) as { items?: TranslateItemInput[] };
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .filter((item) => item && item.id && item.title)
      .slice(0, 15)
      .map((item) => ({
        id: String(item.id),
        title: String(item.title).trim(),
        abstract: item.abstract ? String(item.abstract).trim().slice(0, 2600) : null,
      }));

    if (items.length === 0) {
      return NextResponse.json({ error: 'Nenhum item enviado para tradução.' }, { status: 400 });
    }

    const rawSettings = await getRawSettings(auth.supabase, auth.user.id);

    const system = `Você é um tradutor científico sênior especializado em Ciências da Saúde, Medicina, Nutrição, Neurociência, Psicologia e Ciências do Esporte.
Traduza títulos e resumos de artigos científicos para **Português Brasileiro (PT-BR)** natural, preciso e técnico.

Regras obrigatórias:
1. Preserve EXATAMENTE todos os números, percentuais, valores de p, intervalos de confiança (IC 95%), tamanhos amostrais (n), doses e unidades.
2. Mantenha siglas científicas consagradas quando apropriado (ex.: GLP-1, GIP, IMC, VO2máx, HbA1c, ISSN, ACSM, WHO, AHA, ECR).
3. Não resuma, não omita frases e não acrescente interpretações ou opiniões.
4. Se o campo abstract for null, retorne abstractPt como null.
5. Retorne EXCLUSIVAMENTE um objeto JSON válido no formato:
{
  "translations": {
    "<id>": { "titlePt": "...", "abstractPt": "..." }
  }
}`;

    const userPrompt = `Traduza os seguintes ${items.length} item(ns) para Português Brasileiro (PT-BR):\n\n${JSON.stringify(items)}`;

    const result = await generateCompletion({
      rawSettings,
      system,
      messages: [{ role: 'user', content: userPrompt }],
      maxTokens: 8192,
      temperature: 0.15,
      jsonMode: true,
    });

    const parsed = extractJsonArrayOrObject(result.text) as {
      translations?: Record<string, { titlePt?: string; abstractPt?: string | null }>;
    };

    const rawMap = parsed.translations ?? {};
    const translations: Record<string, TranslatedEntry> = {};

    for (const item of items) {
      const entry = rawMap[item.id];
      if (!entry) continue;
      translations[item.id] = {
        titlePt: typeof entry.titlePt === 'string' && entry.titlePt.trim() ? entry.titlePt.trim() : item.title,
        abstractPt:
          item.abstract === null
            ? null
            : typeof entry.abstractPt === 'string' && entry.abstractPt.trim()
              ? entry.abstractPt.trim()
              : item.abstract,
      };
    }

    return NextResponse.json({
      translations,
      provider: result.provider,
      model: result.model,
    });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json(
        { error: err.message, code: 'MISSING_API_KEY' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao traduzir para PT-BR' },
      { status: 500 }
    );
  }
}
