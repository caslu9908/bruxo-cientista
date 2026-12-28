import type { Article, CriticalAnalysis, MethodologyChunkHit } from '@/types';
import { buildBruxoSystemPrompt } from './persona';
import { generateCompletion } from './providers';

const CRITICAL_ANALYSIS_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    picoPeco: {
      type: 'OBJECT',
      properties: {
        tipo: { type: 'STRING', enum: ['PICO', 'PECO', 'Descritivo'] },
        populacao: { type: 'STRING' },
        intervencaoOuExposicao: { type: 'STRING' },
        comparador: { type: 'STRING' },
        desfechos: { type: 'STRING' },
        sintese: { type: 'STRING' },
      },
      required: ['tipo', 'populacao', 'intervencaoOuExposicao', 'comparador', 'desfechos', 'sintese'],
    },
    hierarquiaEvidencia: {
      type: 'OBJECT',
      properties: {
        tipoEstudo: { type: 'STRING' },
        nivelPiramide: { type: 'STRING' },
        certezaQualitativa: {
          type: 'STRING',
          enum: ['Alta', 'Moderada', 'Baixa', 'Muito Baixa', 'Indeterminada'],
        },
        justificativa: { type: 'STRING' },
        consensosEMetaAnalises: { type: 'STRING' },
      },
      required: ['tipoEstudo', 'nivelPiramide', 'certezaQualitativa', 'justificativa', 'consensosEMetaAnalises'],
    },
    publicoAmostra: {
      type: 'OBJECT',
      properties: {
        tamanhoAmostral: { type: 'STRING' },
        criteriosInclusaoExclusao: { type: 'STRING' },
        poderEstatistico: { type: 'STRING' },
        validadeExterna: { type: 'STRING' },
      },
      required: ['tamanhoAmostral', 'criteriosInclusaoExclusao', 'poderEstatistico', 'validadeExterna'],
    },
    metodologiaEstatistica: {
      type: 'OBJECT',
      properties: {
        desenhoResumo: { type: 'STRING' },
        metodosEstatisticos: { type: 'STRING' },
        adequacao: { type: 'STRING' },
      },
      required: ['desenhoResumo', 'metodosEstatisticos', 'adequacao'],
    },
    riscoDeVies: {
      type: 'OBJECT',
      properties: {
        classificacaoGeral: {
          type: 'STRING',
          enum: ['Baixo', 'Algumas Preocupações', 'Alto', 'Crítico', 'Não Avaliável'],
        },
        conflitosEFinanciamento: { type: 'STRING' },
        randomizacaoECegamento: { type: 'STRING' },
        perdasESeguimento: { type: 'STRING' },
        phackingESpin: { type: 'STRING' },
        sintese: { type: 'STRING' },
      },
      required: [
        'classificacaoGeral',
        'conflitosEFinanciamento',
        'randomizacaoECegamento',
        'perdasESeguimento',
        'phackingESpin',
        'sintese',
      ],
    },
    resultadosPrincipais: {
      type: 'OBJECT',
      properties: {
        achadosChave: { type: 'STRING' },
        significanciaEstatisticaVsClinica: { type: 'STRING' },
        tamanhosDeEfeitoEIC: { type: 'STRING' },
      },
      required: ['achadosChave', 'significanciaEstatisticaVsClinica', 'tamanhosDeEfeitoEIC'],
    },
    limitacoesELacunas: {
      type: 'OBJECT',
      properties: {
        limitacoesPrincipais: { type: 'ARRAY', items: { type: 'STRING' } },
        perguntasNaoRespondidas: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['limitacoesPrincipais', 'perguntasNaoRespondidas'],
    },
    vereditoCritico: {
      type: 'OBJECT',
      properties: {
        pontosPositivos: { type: 'ARRAY', items: { type: 'STRING' } },
        pontosNegativos: { type: 'ARRAY', items: { type: 'STRING' } },
        sinteseHonesta: { type: 'STRING' },
        referenciasMetodologia: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['pontosPositivos', 'pontosNegativos', 'sinteseHonesta', 'referenciasMetodologia'],
    },
    conceitosChave: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: [
    'picoPeco',
    'hierarquiaEvidencia',
    'publicoAmostra',
    'metodologiaEstatistica',
    'riscoDeVies',
    'resultadosPrincipais',
    'limitacoesELacunas',
    'vereditoCritico',
    'conceitosChave',
  ],
};

function sanitizeJsonString(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/,\s*([}\]])/g, '$1');
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const fenced = raw.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('A resposta da IA não continha um JSON válido para a Ficha Técnica.');
  }
  const slice = candidate.slice(start, end + 1);
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    return JSON.parse(sanitizeJsonString(slice)) as Record<string, unknown>;
  }
}

function asString(v: unknown, fallback = 'Não informado no texto disponível.'): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((item) => String(item).trim()).filter(Boolean);
}

export async function generateCriticalAnalysis(params: {
  rawSettings: Record<string, string>;
  article: Article;
  fullText: string | null;
  methodologyHits: MethodologyChunkHit[];
}): Promise<CriticalAnalysis> {
  const textSnippet = (params.fullText || params.article.abstract || '').slice(0, 12000);
  const hasOnlyAbstract = !params.fullText || params.fullText.length < 300;

  const system = buildBruxoSystemPrompt({
    methodologyHits: params.methodologyHits,
    article: params.article,
    articleFullTextSnippet: textSnippet,
  });

  const userPrompt = `Produza a **Ficha Técnica de Análise Crítica** rigorosa para o artigo abaixo.
${hasOnlyAbstract ? 'ATENÇÃO: Você tem acesso APENAS ao resumo/metadados (sem PDF completo). Seja brutalmente honesto e indique "Não reportado no resumo disponível" onde não houver informação — JAMAIS invente números ou critérios!' : 'Baseie-se estritamente no texto completo do artigo e nos critérios da constituição metodológica.'}

Retorne **EXCLUSIVAMENTE** um objeto JSON válido (sem texto antes ou depois) seguindo exatamente esta estrutura:
{
  "picoPeco": {
    "tipo": "PICO" | "PECO" | "Descritivo",
    "populacao": "string",
    "intervencaoOuExposicao": "string",
    "comparador": "string",
    "desfechos": "string",
    "sintese": "string"
  },
  "hierarquiaEvidencia": {
    "tipoEstudo": "string",
    "nivelPiramide": "string",
    "certezaQualitativa": "Alta" | "Moderada" | "Baixa" | "Muito Baixa" | "Indeterminada",
    "justificativa": "string",
    "consensosEMetaAnalises": "string"
  },
  "publicoAmostra": {
    "tamanhoAmostral": "string",
    "criteriosInclusaoExclusao": "string",
    "poderEstatistico": "string",
    "validadeExterna": "string"
  },
  "metodologiaEstatistica": {
    "desenhoResumo": "string",
    "metodosEstatisticos": "string",
    "adequacao": "string"
  },
  "riscoDeVies": {
    "classificacaoGeral": "Baixo" | "Algumas Preocupações" | "Alto" | "Crítico" | "Não Avaliável",
    "conflitosEFinanciamento": "string",
    "randomizacaoECegamento": "string",
    "perdasESeguimento": "string",
    "phackingESpin": "string",
    "sintese": "string"
  },
  "resultadosPrincipais": {
    "achadosChave": "string",
    "significanciaEstatisticaVsClinica": "string",
    "tamanhosDeEfeitoEIC": "string"
  },
  "limitacoesELacunas": {
    "limitacoesPrincipais": ["string"],
    "perguntasNaoRespondidas": ["string"]
  },
  "vereditoCritico": {
    "pontosPositivos": ["string"],
    "pontosNegativos": ["string"],
    "sinteseHonesta": "string",
    "referenciasMetodologia": ["nome do arquivo consultado"]
  },
  "conceitosChave": ["5 a 8 conceitos/teorias-chave curtos para o grafo Smart Connections"]
}`;

  const result = await generateCompletion({
    rawSettings: params.rawSettings,
    system,
    messages: [{ role: 'user', content: userPrompt }],
    maxTokens: 8192,
    temperature: 0.2,
    jsonMode: true,
    responseSchema: CRITICAL_ANALYSIS_RESPONSE_SCHEMA,
  });

  const parsed = extractJsonObject(result.text);
  const pico = (parsed.picoPeco ?? {}) as Record<string, unknown>;
  const hier = (parsed.hierarquiaEvidencia ?? {}) as Record<string, unknown>;
  const amostra = (parsed.publicoAmostra ?? {}) as Record<string, unknown>;
  const metodo = (parsed.metodologiaEstatistica ?? {}) as Record<string, unknown>;
  const vies = (parsed.riscoDeVies ?? {}) as Record<string, unknown>;
  const res = (parsed.resultadosPrincipais ?? {}) as Record<string, unknown>;
  const lim = (parsed.limitacoesELacunas ?? {}) as Record<string, unknown>;
  const ver = (parsed.vereditoCritico ?? {}) as Record<string, unknown>;

  const validCerteza = ['Alta', 'Moderada', 'Baixa', 'Muito Baixa', 'Indeterminada'];
  const validVies = ['Baixo', 'Algumas Preocupações', 'Alto', 'Crítico', 'Não Avaliável'];
  const fallbackRefs = Array.from(new Set(params.methodologyHits.map((h) => h.filename)));

  return {
    picoPeco: {
      tipo: pico.tipo === 'PICO' || pico.tipo === 'PECO' ? pico.tipo : 'Descritivo',
      populacao: asString(pico.populacao),
      intervencaoOuExposicao: asString(pico.intervencaoOuExposicao),
      comparador: asString(pico.comparador),
      desfechos: asString(pico.desfechos),
      sintese: asString(pico.sintese),
    },
    hierarquiaEvidencia: {
      tipoEstudo: asString(hier.tipoEstudo),
      nivelPiramide: asString(hier.nivelPiramide),
      certezaQualitativa: validCerteza.includes(String(hier.certezaQualitativa))
        ? (String(hier.certezaQualitativa) as CriticalAnalysis['hierarquiaEvidencia']['certezaQualitativa'])
        : 'Indeterminada',
      justificativa: asString(hier.justificativa),
      consensosEMetaAnalises: asString(hier.consensosEMetaAnalises),
    },
    publicoAmostra: {
      tamanhoAmostral: asString(amostra.tamanhoAmostral),
      criteriosInclusaoExclusao: asString(amostra.criteriosInclusaoExclusao),
      poderEstatistico: asString(amostra.poderEstatistico),
      validadeExterna: asString(amostra.validadeExterna),
    },
    metodologiaEstatistica: {
      desenhoResumo: asString(metodo.desenhoResumo),
      metodosEstatisticos: asString(metodo.metodosEstatisticos),
      adequacao: asString(metodo.adequacao),
    },
    riscoDeVies: {
      classificacaoGeral: validVies.includes(String(vies.classificacaoGeral))
        ? (String(vies.classificacaoGeral) as CriticalAnalysis['riscoDeVies']['classificacaoGeral'])
        : 'Não Avaliável',
      conflitosEFinanciamento: asString(vies.conflitosEFinanciamento),
      randomizacaoECegamento: asString(vies.randomizacaoECegamento),
      perdasESeguimento: asString(vies.perdasESeguimento),
      phackingESpin: asString(vies.phackingESpin),
      sintese: asString(vies.sintese),
    },
    resultadosPrincipais: {
      achadosChave: asString(res.achadosChave),
      significanciaEstatisticaVsClinica: asString(res.significanciaEstatisticaVsClinica),
      tamanhosDeEfeitoEIC: asString(res.tamanhosDeEfeitoEIC),
    },
    limitacoesELacunas: {
      limitacoesPrincipais: asStringArray(lim.limitacoesPrincipais),
      perguntasNaoRespondidas: asStringArray(lim.perguntasNaoRespondidas),
    },
    vereditoCritico: {
      pontosPositivos: asStringArray(ver.pontosPositivos),
      pontosNegativos: asStringArray(ver.pontosNegativos),
      sinteseHonesta: asString(ver.sinteseHonesta),
      referenciasMetodologia:
        asStringArray(ver.referenciasMetodologia).length > 0
          ? asStringArray(ver.referenciasMetodologia)
          : fallbackRefs,
    },
    conceitosChave: asStringArray(parsed.conceitosChave).slice(0, 8),
    generatedAt: new Date().toISOString(),
    providerUsed: result.provider,
    modelUsed: result.model,
  };
}

export async function generateDivulgacaoMode(params: {
  rawSettings: Record<string, string>;
  article: Article;
  analysis: CriticalAnalysis | null;
  methodologyHits: MethodologyChunkHit[];
}): Promise<string> {
  const system = buildBruxoSystemPrompt({
    methodologyHits: params.methodologyHits,
    article: params.article,
  });

  const prompt = `Ative o **Modo Divulgação Científica (Bloco 9)** para o artigo "${params.article.title}".

Crie um guia prático e ético em Markdown para o usuário divulgar este conteúdo nas redes sociais (carrossel/thread/reels) **sem sensacionalismo**, **sem extrapolação indevida** e preservando o rigor metodológico:

1. **Gancho Honesto (3 opções):** Chamativas, mas cientificamente verdadeiras.
2. **A Ideia Central em Linguagem Simples:** Com uma analogia inteligente.
3. **O que o Estudo Mostra de Fato vs. O que Ele NÃO Prova:** Lista lado a lado.
4. **O Nuance Metodológico (O "Pulo do Gato"):** Ensine ao público 1 conceito crítico.
5. **Roteiro Sugerido (5 slides/tópicos curtos):** Pronto para Instagram/X/YouTube Shorts.
6. **Alerta de Frases para EVITAR:** 2-3 exageros comuns da mídia.`;

  const res = await generateCompletion({
    rawSettings: params.rawSettings,
    system,
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 1800,
    temperature: 0.45,
  });

  return res.text;
}
