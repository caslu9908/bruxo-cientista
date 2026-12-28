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

    const cleanModel = model.trim().replace(/^models\//i, '');
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.system }] },
          contents,
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
            ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro na API Gemini (${res.status}): ${errText.slice(0, 300)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const nonThought = parts.filter((p) => !p.thought);
    const chosen = nonThought.length > 0 ? nonThought : parts;
    const text = chosen
      .map((p) => p.text || '')
      .join('')
      .trim();
    return { text, provider, model };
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
