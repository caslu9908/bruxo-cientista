'use client';

import { Check, Loader2, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AiProvider, AppSettings, EmbeddingMode } from '@/types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings | null;
  onClose: () => void;
  onSaved: (settings: AppSettings) => void;
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  anthropic: 'claude-sonnet-4-20250514',
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o-mini',
  ollama: 'llama3.1:8b',
};

export function SettingsModal({
  open,
  settings,
  onClose,
  onSaved,
}: SettingsModalProps) {
  const [aiProvider, setAiProvider] = useState<AiProvider>('anthropic');
  const [aiModel, setAiModel] = useState('claude-sonnet-4-20250514');
  const [embeddingMode, setEmbeddingMode] = useState<EmbeddingMode>('local');
  const [embeddingApiProvider, setEmbeddingApiProvider] = useState<'openai' | 'gemini'>('openai');
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState('http://localhost:11434');
  const [unpaywallEmail, setUnpaywallEmail] = useState('bruxo.cientista@local.app');
  const [journalsText, setJournalsText] = useState('');
  const [anthropicApiKey, setAnthropicApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings || !open) return;
    setAiProvider(settings.aiProvider);
    setAiModel(settings.aiModel);
    setEmbeddingMode(settings.embeddingMode);
    setEmbeddingApiProvider(settings.embeddingApiProvider);
    setOllamaBaseUrl(settings.ollamaBaseUrl);
    setUnpaywallEmail(settings.unpaywallEmail);
    setJournalsText(settings.highImpactJournals.join('\n'));
    setAnthropicApiKey('');
    setOpenaiApiKey('');
    setGeminiApiKey('');
    setSaved(false);
  }, [settings, open]);

  if (!open) return null;

  const handleProviderChange = (p: AiProvider) => {
    setAiProvider(p);
    setAiModel(DEFAULT_MODELS[p]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aiProvider,
          aiModel,
          embeddingMode,
          embeddingApiProvider,
          ollamaBaseUrl,
          unpaywallEmail,
          highImpactJournals: journalsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          ...(anthropicApiKey.trim() ? { anthropicApiKey: anthropicApiKey.trim() } : {}),
          ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
          ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { settings: AppSettings };
        onSaved(data.settings);
        setSaved(true);
        setTimeout(() => onClose(), 600);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 shadow-2xl">
        <div className="p-4 border-b border-zinc-200 dark:border-obsidian-700 flex items-center justify-between sticky top-0 bg-white dark:bg-obsidian-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Configurações do Bruxo Cientista
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-obsidian-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 text-xs">
          {/* AI Provider */}
          <div className="space-y-2">
            <label className="font-semibold text-zinc-800 dark:text-zinc-200 block">
              Provedor de IA (Cérebro do Bruxo)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'anthropic', label: 'Claude (padrão)' },
                  { id: 'gemini', label: 'Gemini' },
                  { id: 'openai', label: 'OpenAI' },
                  { id: 'ollama', label: 'Ollama local' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleProviderChange(p.id)}
                  className={`px-2 py-2 rounded-lg border text-[11px] font-medium transition-colors ${
                    aiProvider === p.id
                      ? 'border-brown-500 bg-brown-500/15 text-brown-700 dark:text-brown-300'
                      : 'border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div>
              <label className="text-[11px] text-zinc-500 block mb-1">Modelo</label>
              <input
                type="text"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 font-mono text-[11px]"
              />
            </div>
          </div>

          {/* API Keys */}
          <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-obsidian-700">
            <label className="font-semibold text-zinc-800 dark:text-zinc-200 block">
              Chaves de API (salvas na sua conta Supabase ou via Vercel)
            </label>
            <KeyInput
              label="Anthropic / Claude API Key"
              configured={Boolean(settings?.hasAnthropicKey)}
              fromEnv={Boolean(settings?.envHasAnthropicKey)}
              value={anthropicApiKey}
              onChange={setAnthropicApiKey}
              placeholder="sk-ant-..."
            />
            <KeyInput
              label="OpenAI API Key (opcional)"
              configured={Boolean(settings?.hasOpenaiKey)}
              fromEnv={Boolean(settings?.envHasOpenaiKey)}
              value={openaiApiKey}
              onChange={setOpenaiApiKey}
              placeholder="sk-..."
            />
            <KeyInput
              label="Gemini API Key (opcional)"
              configured={Boolean(settings?.hasGeminiKey)}
              fromEnv={Boolean(settings?.envHasGeminiKey)}
              value={geminiApiKey}
              onChange={setGeminiApiKey}
              placeholder="AIza..."
            />
            {aiProvider === 'ollama' && (
              <div>
                <label className="text-[11px] text-zinc-500 block mb-1">URL do Ollama</label>
                <input
                  type="text"
                  value={ollamaBaseUrl}
                  onChange={(e) => setOllamaBaseUrl(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 font-mono text-[11px]"
                />
              </div>
            )}
          </div>

          {/* Embeddings */}
          <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-obsidian-700">
            <label className="font-semibold text-zinc-800 dark:text-zinc-200 block">
              Embeddings (RAG + Smart Connections)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEmbeddingMode('local')}
                className={`p-2 rounded-lg border text-left ${
                  embeddingMode === 'local'
                    ? 'border-brown-500 bg-brown-500/15'
                    : 'border-zinc-200 dark:border-obsidian-700'
                }`}
              >
                <div className="font-medium text-zinc-900 dark:text-zinc-100">Local (Padrão)</div>
                <div className="text-[10px] text-zinc-500">Offline e gratuito no computador</div>
              </button>
              <button
                type="button"
                onClick={() => setEmbeddingMode('api')}
                className={`p-2 rounded-lg border text-left ${
                  embeddingMode === 'api'
                    ? 'border-brown-500 bg-brown-500/15'
                    : 'border-zinc-200 dark:border-obsidian-700'
                }`}
              >
                <div className="font-medium text-zinc-900 dark:text-zinc-100">Via API</div>
                <div className="text-[10px] text-zinc-500">OpenAI ou Gemini embeddings</div>
              </button>
            </div>
            {embeddingMode === 'api' && (
              <select
                value={embeddingApiProvider}
                onChange={(e) => setEmbeddingApiProvider(e.target.value as 'openai' | 'gemini')}
                className="w-full px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 text-[11px]"
              >
                <option value="openai">OpenAI (text-embedding-3-small)</option>
                <option value="gemini">Google Gemini (text-embedding-004)</option>
              </select>
            )}
          </div>

          {/* Unpaywall & Journals */}
          <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-obsidian-700">
            <label className="font-semibold text-zinc-800 dark:text-zinc-200 block">
              Email Polite Pool (OpenAlex / Unpaywall)
            </label>
            <input
              type="email"
              value={unpaywallEmail}
              onChange={(e) => setUnpaywallEmail(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 text-[11px]"
            />

            <label className="font-semibold text-zinc-800 dark:text-zinc-200 block pt-1">
              Periódicos de Alto Impacto (1 por linha)
            </label>
            <textarea
              rows={4}
              value={journalsText}
              onChange={(e) => setJournalsText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 font-mono text-[10px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-obsidian-700 text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brown-600 hover:bg-brown-500 text-white text-xs font-medium disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : saved ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {saved ? 'Salvo!' : 'Salvar Configurações'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function KeyInput({
  label,
  configured,
  fromEnv,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  configured: boolean;
  fromEnv: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="text-zinc-600 dark:text-zinc-300">{label}</span>
        {configured && (
          <span className="text-[10px] text-brown-600 dark:text-brown-400">
            ● configurada {fromEnv ? '(.env.local)' : '(salva)'}
          </span>
        )}
      </div>
      <input
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={configured ? 'Deixe vazio para manter a chave atual' : placeholder}
        className="w-full px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 font-mono text-[11px]"
      />
    </div>
  );
}
