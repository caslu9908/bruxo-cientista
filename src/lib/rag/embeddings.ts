const HASH_DIM = 256;

function normalizeVector(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  const denom = Math.sqrt(norm) || 1;
  return vec.map((v) => Number((v / denom).toFixed(6)));
}

function fnv1a(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'que', 'com', 'para', 'uma', 'uns', 'das', 'dos', 'por', 'mais', 'como',
  'sobre', 'entre', 'pelo', 'pela', 'sao', 'não', 'nao', 'este', 'esta',
  'estudo', 'study', 'using', 'into', 'have', 'been', 'will', 'than', 'also',
  'can', 'may', 'its', 'their', 'our', 'but', 'not', 'all', 'has',
]);

/**
 * Vetor determinístico local (256 dimensões, zero dependências nativas — ideal para Vercel Serverless).
 */
export function localDeterministicEmbed(text: string): number[] {
  const vec = new Array<number>(HASH_DIM).fill(0);
  const cleaned = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');

  const tokens = cleaned
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    .slice(0, 600);

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const h = fnv1a(t);
    vec[h % HASH_DIM] += ((h & 1) === 0 ? 1 : -1) * 1.4;

    if (t.length >= 5) {
      const sh = fnv1a(`st:${t.slice(0, 5)}`);
      vec[sh % HASH_DIM] += ((sh & 1) === 0 ? 1 : -1) * 0.9;
    }

    if (i < tokens.length - 1) {
      const bh = fnv1a(`${t}_${tokens[i + 1]}`);
      vec[bh % HASH_DIM] += ((bh & 1) === 0 ? 1 : -1) * 0.65;
    }
  }

  return normalizeVector(vec);
}

async function embedViaApi(
  text: string,
  provider: 'openai' | 'gemini',
  rawSettings: Record<string, string>
): Promise<number[] | null> {
  const input = text.slice(0, 6000);
  if (provider === 'openai') {
    const key = rawSettings.openai_api_key || process.env.OPENAI_API_KEY || '';
    if (!key) return null;
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ model: 'text-embedding-3-small', input }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
    const emb = data.data?.[0]?.embedding;
    return emb ? normalizeVector(emb) : null;
  }

  const key = rawSettings.gemini_api_key || process.env.GEMINI_API_KEY || '';
  if (!key) return null;
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        model: 'models/text-embedding-004',
        content: { parts: [{ text: input }] },
      }),
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { embedding?: { values?: number[] } };
  const emb = data.embedding?.values;
  return emb ? normalizeVector(emb) : null;
}

export async function embedText(
  text: string,
  options?: {
    preferFastLocal?: boolean;
    rawSettings?: Record<string, string>;
  }
): Promise<{ vector: number[]; engine: 'api' | 'local-hash' }> {
  const cleaned = text.trim();
  if (!cleaned) {
    return { vector: new Array<number>(HASH_DIM).fill(0), engine: 'local-hash' };
  }

  const raw = options?.rawSettings;
  if (raw && raw.embedding_mode === 'api' && !options?.preferFastLocal) {
    try {
      const apiProvider = (raw.embedding_api_provider as 'openai' | 'gemini') || 'openai';
      const apiVec = await embedViaApi(cleaned, apiProvider, raw);
      if (apiVec) return { vector: apiVec, engine: 'api' };
    } catch {
      // fall back to deterministic local
    }
  }

  return { vector: localDeterministicEmbed(cleaned), engine: 'local-hash' };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (!denom) return 0;
  return dot / denom;
}
