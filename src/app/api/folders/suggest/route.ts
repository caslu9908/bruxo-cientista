import { NextResponse } from 'next/server';
import { generateCompletion } from '@/lib/ai/providers';
import { getRawSettings, listFolders } from '@/lib/db/queries';
import { cosineSimilarity, localDeterministicEmbed } from '@/lib/rag/embeddings';
import { requireAuth } from '@/lib/supabase/server';
import type { Folder, FolderSuggestionResult } from '@/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ALLOWED_AREAS = [
  'Saúde, Metabolismo e Clínica',
  'Mente, Comportamento e Sociedade',
  'Esportes e Performance',
  'Outros Temas',
] as const;

const SUGGEST_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    matchedFolders: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          folderId: { type: 'STRING' },
          confidence: { type: 'STRING', enum: ['alta', 'media'] },
          reason: { type: 'STRING' },
        },
        required: ['folderId', 'confidence', 'reason'],
      },
    },
    shouldCreateNew: { type: 'BOOLEAN' },
    newFolderSuggestion: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        areaGroup: {
          type: 'STRING',
          enum: [...ALLOWED_AREAS],
        },
        reason: { type: 'STRING' },
      },
      required: ['name', 'areaGroup', 'reason'],
    },
    suggestedTags: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
  },
  required: ['matchedFolders', 'shouldCreateNew', 'suggestedTags'],
};

function sanitizeJsonString(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/,\s*([}\]])/g, '$1');
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const fenced = raw.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('JSON inválido');
  }
  const slice = candidate.slice(start, end + 1);
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    return JSON.parse(sanitizeJsonString(slice)) as Record<string, unknown>;
  }
}

function localFallbackSuggest(
  folders: Folder[],
  title: string,
  abstract: string,
  concepts: string[]
): FolderSuggestionResult {
  const qVec = localDeterministicEmbed(`${title} ${concepts.join(' ')} ${abstract.slice(0, 800)}`);
  const scored = folders
    .map((f) => ({
      folder: f,
      sim: cosineSimilarity(qVec, localDeterministicEmbed(`${f.name} ${f.areaGroup}`)),
    }))
    .sort((a, b) => b.sim - a.sim);

  const goodMatches = scored.filter((s) => s.sim >= 0.14).slice(0, 3);
  const shouldCreateNew = goodMatches.length === 0 || goodMatches[0].sim < 0.22;

  return {
    matchedFolders: goodMatches.map((m) => ({
      folderId: m.folder.id,
      folderName: m.folder.name,
      areaGroup: m.folder.areaGroup,
      confidence: m.sim >= 0.28 ? 'alta' : 'media',
      reason: 'Compatibilidade semântica local com o título/resumo.',
    })),
    shouldCreateNew,
    newFolderSuggestion: shouldCreateNew
      ? {
          name: (concepts[0] || title.split(/\s+/).slice(0, 3).join(' ')).slice(0, 38),
          areaGroup: goodMatches[0]?.folder.areaGroup || 'Outros Temas',
          reason: 'Nenhuma pasta existente apresentou alta aderência automática (sugestão local).',
        }
      : null,
    suggestedTags: concepts.slice(0, 3),
    source: 'local',
  };
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const body = (await request.json()) as {
      title?: string;
      abstract?: string | null;
      concepts?: string[];
      journal?: string | null;
      studyType?: string | null;
    };

    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json({ error: 'Título do artigo é obrigatório.' }, { status: 400 });
    }

    const abstract = body.abstract?.trim() || '';
    const concepts = Array.isArray(body.concepts)
      ? body.concepts.map((c) => String(c).trim()).filter(Boolean).slice(0, 10)
      : [];

    const [folders, rawSettings] = await Promise.all([
      listFolders(auth.supabase, auth.user.id),
      getRawSettings(auth.supabase, auth.user.id),
    ]);

    const folderMap = new Map(folders.map((f) => [f.id, f]));
    const folderListText = folders
      .map((f) => `- id: "${f.id}" | nome: "${f.name}" | área: "${f.areaGroup}"`)
      .join('\n');

    try {
      const system = `Você é o bibliotecário científico do Bruxo Cientista.
Sua tarefa é classificar um artigo nas pastas temáticas existentes do usuário e sugerir uma **nova pasta** apenas se nenhuma pasta existente cobrir bem o tema principal (ou se houver um subtema específico muito relevante que mereça pasta própria).

Regras:
1. Retorne até 3 pastas existentes compatíveis em \`matchedFolders\`, usando **exatamente** os \`id\` fornecidos na lista.
2. Nunca invente \`folderId\` que não esteja na lista.
3. Marque \`shouldCreateNew: true\` quando nenhuma pasta existente tiver aderência alta ou quando o tema for claramente novo (ex.: sono, longevidade, saúde intestinal, epigenética, saúde da mulher, dor crônica, psicometria, metodologia científica, etc.).
4. Quando \`shouldCreateNew: true\`, forneça \`newFolderSuggestion\` com nome curto e limpo em Português Brasileiro (2 a 4 palavras, sem emojis) e uma das áreas válidas.
5. Sugira até 3 \`suggestedTags\` curtas em PT-BR (tags transversais úteis para cruzar temas, ex.: "adolescentes", "meta-analise", "sono").
6. Responda exclusivamente com JSON válido.`;

      const userPrompt = `Pastas existentes do usuário:
${folderListText || '(nenhuma pasta cadastrada ainda)'}

Artigo para classificar:
- Título: ${title}
${body.journal ? `- Periódico: ${body.journal}` : ''}
${body.studyType ? `- Tipo de estudo: ${body.studyType}` : ''}
${concepts.length ? `- Conceitos: ${concepts.join(', ')}` : ''}
${abstract ? `- Resumo: ${abstract.slice(0, 1400)}` : ''}`;

      const completion = await generateCompletion({
        rawSettings,
        system,
        messages: [{ role: 'user', content: userPrompt }],
        maxTokens: 900,
        temperature: 0.2,
        jsonMode: true,
        responseSchema: SUGGEST_SCHEMA,
      });

      const parsed = parseJsonObject(completion.text);
      const rawMatches = Array.isArray(parsed.matchedFolders) ? parsed.matchedFolders : [];

      const matchedFolders: FolderSuggestionResult['matchedFolders'] = [];
      const seenIds = new Set<string>();
      for (const m of rawMatches) {
        if (!m || typeof m !== 'object') continue;
        const rec = m as Record<string, unknown>;
        const fid = String(rec.folderId || '').trim();
        const folder = folderMap.get(fid);
        if (!folder || seenIds.has(fid)) continue;
        seenIds.add(fid);
        matchedFolders.push({
          folderId: folder.id,
          folderName: folder.name,
          areaGroup: folder.areaGroup,
          confidence: rec.confidence === 'alta' ? 'alta' : 'media',
          reason: String(rec.reason || 'Tema compatível.').trim(),
        });
        if (matchedFolders.length >= 3) break;
      }

      const rawNew =
        parsed.newFolderSuggestion && typeof parsed.newFolderSuggestion === 'object'
          ? (parsed.newFolderSuggestion as Record<string, unknown>)
          : null;

      const suggestedName = rawNew ? String(rawNew.name || '').trim().slice(0, 48) : '';
      const areaCandidate = rawNew ? String(rawNew.areaGroup || '').trim() : '';
      const validArea = (ALLOWED_AREAS as readonly string[]).includes(areaCandidate)
        ? areaCandidate
        : 'Outros Temas';

      const alreadyExistsByName = suggestedName
        ? folders.some((f) => f.name.toLowerCase() === suggestedName.toLowerCase())
        : false;

      const shouldCreateNew = Boolean(
        (parsed.shouldCreateNew || matchedFolders.length === 0) &&
          suggestedName &&
          !alreadyExistsByName
      );

      const suggestedTags = Array.isArray(parsed.suggestedTags)
        ? parsed.suggestedTags
            .map((t) => String(t).trim().replace(/^#+/, ''))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      const payload: FolderSuggestionResult = {
        matchedFolders,
        shouldCreateNew,
        newFolderSuggestion: shouldCreateNew
          ? {
              name: suggestedName,
              areaGroup: validArea,
              reason: String(rawNew?.reason || 'Tema ainda não coberto pelas pastas atuais.').trim(),
            }
          : null,
        suggestedTags,
        source: 'ai',
      };

      return NextResponse.json(payload);
    } catch {
      return NextResponse.json(localFallbackSuggest(folders, title, abstract, concepts));
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao sugerir pastas' },
      { status: 500 }
    );
  }
}
