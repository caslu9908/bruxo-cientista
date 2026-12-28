import Anthropic from '@anthropic-ai/sdk';
import { getEffectiveApiKeyFromRaw } from '@/lib/db/queries';
import type { AiProvider } from '@/types';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmResult {
  text: string;
  provider: AiProvider;
  model: string;
}

export class MissingApiKeyError extends Error {
  provider: AiProvider;
  constructor(provider: AiProvider) {
    const label =
      provider === 'anthropic'
        ? 'Anthropic / Claude (ANTHROPIC_API_KEY)'
        : provider === 'openai'
          ? 'OpenAI (OPENAI_API_KEY)'
          : provider === 'gemini'
            ? 'Google Gemini (GEMINI_API_KEY)'
            : 'Ollama';
    super(
      `Chave de API não configurada para **${label}**. Abra o botão **Configurações** no topo direito (ou configure a variável de ambiente na Vercel) para ativar o cérebro do Bruxo Cientista.`
    );
    this.name = 'MissingApiKeyError';
    this.provider = provider;
  }
}

export function getActiveProviderConfigFromRaw(raw: Record<string, string>): {
  provider: AiProvider;
  model: string;
  ollamaBaseUrl: string;
} {
  const provider = (raw.ai_provider as AiProvider) || 'anthropic';
  const defaultModel =
    provider === 'anthropic'
      ? 'claude-sonnet-4-20250514'
      : provider === 'openai'
        ? 'gpt-4o-mini'
        : provider === 'gemini'
          ? 'gemini-3.5-flash'
          : 'llama3.1:8b';
  return {
    provider,
    model: raw.ai_model || defaultModel,
    ollamaBaseUrl: raw.ollama_base_url || 'http://localhost:11434',
  };
}

export async function generateCompletion(params: {
  rawSettings: Record<string, string>;
  system: string;
  messages: LlmMessage[];
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
}): Promise<LlmResult> {
  const { provider, model, ollamaBaseUrl } = getActiveProviderConfigFromRaw(
    params.rawSettings
  );
  const maxTokens = params.maxTokens ?? 2400;
  const temperature = params.temperature ?? 0.35;

  if (provider === 'anthropic') {
    const apiKey = getEffectiveApiKeyFromRaw(params.rawSettings, 'anthropic');
    if (!apiKey) throw new MissingApiKeyError('anthropic');

    const client = new Anthropic({ apiKey });
    const response = await client.messages.create({
      model,
      max_tokens: maxTokens,
      temperature,
      system: params.system,
      messages: params.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();

    return { text, provider, model };
  }

  if (provider === 'openai') {
    const apiKey = getEffectiveApiKeyFromRaw(params.rawSettings, 'openai');
    if (!apiKey) throw new MissingApiKeyError('openai');

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        messages: [
          { role: 'system', content: params.system },
          ...params.messages,
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro na API OpenAI (${res.status}): ${errText.slice(0, 300)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return {
      text: data.choices?.[0]?.message?.content?.trim() || '',
      provider,
      model,
    };
  }

  if (provider === 'gemini') {
    const apiKey = getEffectiveApiKeyFromRaw(params.rawSettings, 'gemini');
    if (!apiKey) throw new MissingApiKeyError('gemini');

    const contents = params.messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const requestBody = JSON.stringify({
      systemInstruction: { parts: [{ text: params.system }] },
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
        ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
      },
    });

    interface GeminiResponseData {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    }

    const callGeminiOnce = async (modelId: string, timeoutMs: number) => {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: requestBody,
            signal: AbortSignal.timeout(timeoutMs),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as GeminiResponseData;
          return { ok: true as const, status: res.status, data, errText: '' };
        }
        const errText = await res.text();
        return { ok: false as const, status: res.status, data: null, errText };
      } catch (err) {
        const isTimeout =
          err instanceof Error &&
          (err.name === 'TimeoutError' || err.name === 'AbortError');
        if (isTimeout) {
          return {
            ok: false as const,
            status: 504,
            data: null,
            errText: 'Tempo limite da tentativa excedido.',
          };
        }
        throw err;
      }
    };

    const extractGeminiText = (data: GeminiResponseData) => {
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const nonThought = parts.filter((p) => !p.thought);
      const chosen = nonThought.length > 0 ? nonThought : parts;
      return chosen
        .map((p) => p.text || '')
        .join('')
        .trim();
    };

    const discoverFallbackModels = async (exclude: string): Promise<string[]> => {
      try {
        const listRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models',
          {
            headers: { 'x-goog-api-key': apiKey },
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!listRes.ok) return [];
        const listData = (await listRes.json()) as {
          models?: Array<{
            name?: string;
            supportedGenerationMethods?: string[];
          }>;
        };
        const skipRegex = /(embedding|imagen|veo|tts|audio|aqa|robotics|computer-use)/i;
        const candidates = (listData.models || [])
          .filter((m) => {
            const id = (m.name || '').replace(/^models\//i, '');
            if (!id || id === exclude || !id.toLowerCase().includes('gemini')) return false;
            if (skipRegex.test(id)) return false;
            return (m.supportedGenerationMethods || []).includes('generateContent');
          })
          .map((m) => String(m.name || '').replace(/^models\//i, ''));

        const rank = (id: string) => {
          let s = 0;
          if (id.includes('flash')) s += 40;
          if (id.includes('lite')) s += 20;
          if (id.includes('pro')) s += 10;
          const ver = id.match(/gemini-(\d+(?:\.\d+)?)/i);
          if (ver) s += Number(ver[1]) * 5;
          if (id.includes('exp') || id.includes('preview')) s -= 15;
          return s;
        };
        candidates.sort((a, b) => rank(b) - rank(a));
        return candidates.slice(0, 3);
      } catch {
        return [];
      }
    };

    const isRetryableStatus = (status: number) =>
      status === 503 || status === 504 || status === 429 || status === 404;

    const cleanModel = model.trim().replace(/^models\//i, '');
    let attempt = await callGeminiOnce(cleanModel, 22000);
    if (attempt.ok) {
      return { text: extractGeminiText(attempt.data), provider, model: cleanModel };
    }

    // Retry once after 1.5s only on quick 503/429 (on 504 timeout jump straight to fast fallbacks)
    if (attempt.status === 503 || attempt.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      attempt = await callGeminiOnce(cleanModel, 18000);
      if (attempt.ok) {
        return { text: extractGeminiText(attempt.data), provider, model: cleanModel };
      }
    }

    // Automatically fall back to up to 2 alternative available Gemini models (keeps total under Vercel 60s)
    if (isRetryableStatus(attempt.status)) {
      const fallbacks = (await discoverFallbackModels(cleanModel)).slice(0, 2);
      for (const altModel of fallbacks) {
        const altAttempt = await callGeminiOnce(altModel, 14000);
        if (altAttempt.ok) {
          return {
            text: extractGeminiText(altAttempt.data),
            provider,
            model: altModel,
          };
        }
        attempt = altAttempt;
      }

      if (attempt.status === 503 || attempt.status === 429 || attempt.status === 504) {
        throw new Error(
          `Os servidores gratuitos do Google Gemini estão em pico temporário ou lentos no momento (HTTP ${attempt.status}) mesmo após tentar modelos alternativos automaticamente. Aguarde cerca de 30–60 segundos e envie novamente.`
        );
      }
    }

    throw new Error(
      `Erro na API Gemini (${attempt.status}): ${attempt.errText.slice(0, 300)}`
    );
  }

  // Ollama
  const cleanUrl = ollamaBaseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      options: { temperature },
      messages: [{ role: 'system', content: params.system }, ...params.messages],
    }),
  });
  if (!res.ok) {
    throw new Error(
      `Não foi possível conectar ao Ollama em ${cleanUrl} (status ${res.status}).`
    );
  }
  const data = (await res.json()) as { message?: { content?: string } };
  return { text: data.message?.content?.trim() || '', provider, model };
}
