'use client';

import {
  ChevronDown,
  ChevronRight,
  History,
  Loader2,
  MessageSquare,
  ScrollText,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BruxoIcon } from '@/components/ui/BruxoIcon';
import { cn } from '@/lib/utils';
import type { Article, ChatMessage } from '@/types';

interface ChatSessionSummary {
  articleId: string | null;
  title: string;
  messageCount: number;
  lastMessagePreview: string;
  lastActivityAt: string;
}

interface BruxoChatProps {
  article: Article | null;
  pendingQuote: { quote: string; question?: string } | null;
  onClearPendingQuote: () => void;
  onOpenSettings: () => void;
  onSelectArticleId?: (articleId: string) => void;
}

export function BruxoChat({
  article,
  pendingQuote,
  onClearPendingQuote,
  onOpenSettings,
  onSelectArticleId,
}: BruxoChatProps) {
  const [chatScope, setChatScope] = useState<'article' | 'general'>(
    article ? 'article' : 'general'
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; missingKey?: boolean } | null>(null);
  const [expandedCiteId, setExpandedCiteId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const effectiveArticleId = chatScope === 'article' ? article?.id ?? null : null;

  useEffect(() => {
    setChatScope(article ? 'article' : 'general');
  }, [article?.id]);

  useEffect(() => {
    const query = effectiveArticleId
      ? `?articleId=${encodeURIComponent(effectiveArticleId)}`
      : '';
    fetch(`/api/chat${query}`)
      .then((r) => r.json())
      .then((d: { messages?: ChatMessage[] }) => setMessages(d.messages || []))
      .catch(() => setMessages([]));
    setError(null);
  }, [effectiveArticleId]);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await fetch('/api/chat?mode=sessions');
      if (res.ok) {
        const data = (await res.json()) as { sessions?: ChatSessionSummary[] };
        setSessions(data.sessions || []);
      }
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    if (showHistory) void loadSessions();
  }, [showHistory, loadSessions]);

  useEffect(() => {
    if (pendingQuote?.question) {
      setInput(pendingQuote.question);
      if (pendingQuote.quote && article) {
        setChatScope('article');
      }
      setShowHistory(false);
    }
  }, [pendingQuote, article]);

  useEffect(() => {
    if (!showHistory) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loading, showHistory]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    setLoading(true);
    setError(null);
    const quoteToSend = pendingQuote?.quote || null;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: effectiveArticleId,
          message: text,
          highlightQuote: quoteToSend,
        }),
      });
      const raw = await res.text();
      let data: { messages?: ChatMessage[]; error?: string; code?: string };
      try {
        data = JSON.parse(raw) as {
          messages?: ChatMessage[];
          error?: string;
          code?: string;
        };
      } catch {
        data = {
          error:
            res.status === 504 || /timeout|timed out/i.test(raw)
              ? 'A resposta excedeu o tempo limite (timeout 504). Tente novamente ou selecione um modelo **`flash`** em **Configurações**.'
              : `Erro inesperado do servidor (HTTP ${res.status}): ${raw.slice(0, 180)}`,
        };
      }
      if (!res.ok) {
        setError({
          text: data.error || 'Erro ao conversar com o Bruxo Cientista.',
          missingKey: data.code === 'MISSING_API_KEY',
        });
        return;
      }
      if (data.messages) {
        setMessages(data.messages);
        setInput('');
        onClearPendingQuote();
      }
    } catch (err) {
      setError({ text: err instanceof Error ? err.message : 'Erro de conexão.' });
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Apagar permanentemente esta conversa salva?')) return;
    const query = effectiveArticleId
      ? `?articleId=${encodeURIComponent(effectiveArticleId)}`
      : '';
    await fetch(`/api/chat${query}`, { method: 'DELETE' });
    setMessages([]);
    void loadSessions();
  };

  const quickPrompts = effectiveArticleId && article
    ? [
        'Qual é o maior risco de viés deste estudo?',
        'Diferencie significância estatística e clínica aqui.',
        'Como transformar isso em divulgação didática sem sensacionalismo?',
      ]
    : [
        'Como identificar spin ou p-hacking em um ECR?',
        'Explique a diferença entre risco relativo e NNT com uma analogia.',
        'Quando um ECR grande supera uma meta-análise?',
      ];

  return (
    <aside className="h-full flex flex-col bg-zinc-50 dark:bg-obsidian-900 border-l border-zinc-200 dark:border-obsidian-700/80 overflow-hidden">
      {/* Header */}
      <div className="shrink-0 p-3 border-b border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BruxoIcon size="sm" />
              <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Bruxo Cientista
              </h2>
            </div>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {effectiveArticleId && article
                ? `Artigo: ${article.title}`
                : 'Orientação geral · Metodologia + Biblioteca'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              title="Histórico de conversas salvas"
              className={cn(
                'flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors',
                showHistory
                  ? 'border-brown-500/40 bg-brown-500/15 text-brown-700 dark:text-brown-200'
                  : 'border-zinc-200 dark:border-obsidian-700 text-zinc-500 dark:text-zinc-300 hover:border-brown-500/40'
              )}
            >
              <History className="w-3 h-3" />
              <span>Histórico</span>
            </button>
            {messages.length > 0 && !showHistory && (
              <button
                type="button"
                onClick={handleClear}
                title="Limpar conversa atual"
                className="p-1.5 rounded text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Seletor rápido Artigo vs. Geral quando há artigo aberto */}
        {article && !showHistory && (
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700/60 text-[10px]">
            <button
              type="button"
              onClick={() => setChatScope('article')}
              className={cn(
                'py-1 px-2 rounded-md font-medium truncate transition-colors',
                chatScope === 'article'
                  ? 'bg-white dark:bg-obsidian-700 text-brown-700 dark:text-brown-200 shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              )}
            >
              Este artigo
            </button>
            <button
              type="button"
              onClick={() => setChatScope('general')}
              className={cn(
                'py-1 px-2 rounded-md font-medium truncate transition-colors',
                chatScope === 'general'
                  ? 'bg-white dark:bg-obsidian-700 text-brown-700 dark:text-brown-200 shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              )}
            >
              Orientação geral
            </button>
          </div>
        )}
      </div>

      {/* History Drawer or Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {showHistory ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Conversas salvas na nuvem ({sessions.length})
              </span>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-[10px] text-brown-600 dark:text-brown-300 hover:underline"
              >
                Voltar
              </button>
            </div>

            {loadingSessions ? (
              <div className="py-8 flex justify-center text-xs text-zinc-500">
                <Loader2 className="w-4 h-4 animate-spin text-brown-400" />
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-obsidian-700 text-center text-[11px] text-zinc-500">
                Nenhuma conversa salva ainda. Envie uma pergunta para o Bruxo e ela ficará guardada automaticamente no Supabase.
              </div>
            ) : (
              sessions.map((s) => {
                const isActive = s.articleId === effectiveArticleId;
                return (
                  <button
                    key={s.articleId ?? '__general__'}
                    type="button"
                    onClick={() => {
                      if (!s.articleId) {
                        setChatScope('general');
                        setShowHistory(false);
                      } else if (onSelectArticleId) {
                        onSelectArticleId(s.articleId);
                        setChatScope('article');
                        setShowHistory(false);
                      }
                    }}
                    className={cn(
                      'w-full text-left p-2.5 rounded-xl border transition-colors space-y-1',
                      isActive
                        ? 'bg-brown-500/10 border-brown-500/40'
                        : 'bg-white dark:bg-obsidian-850 border-zinc-200 dark:border-obsidian-700/70 hover:border-brown-500/40'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                        <MessageSquare className="w-3 h-3 text-brown-400 shrink-0" />
                        {s.title}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {s.messageCount}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                      {s.lastMessagePreview}
                    </p>
                    <p className="text-[9px] font-mono text-zinc-400">
                      {new Date(s.lastActivityAt).toLocaleString('pt-BR')}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        ) : messages.length === 0 ? (
          <div className="space-y-3 py-4">
            <div className="p-3 rounded-xl bg-white dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700/70 space-y-1.5">
              <p className="text-xs font-medium text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-brown-500" />
                Orientador Científico Sênior
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Pergunte sobre estatística, fisiologia, desenho de estudo, vieses ou tradução científica. Eu sempre consulto sua pasta{' '}
                <code className="font-mono text-[10px]">/knowledge_base/metodologia/</code> antes de responder.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 px-1">
                Perguntas sugeridas
              </p>
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => sendMessage(p)}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-[11px] bg-white dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700/70 hover:border-brown-500/50 text-zinc-700 dark:text-zinc-300 transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            const isExpanded = expandedCiteId === m.id;
            return (
              <div
                key={m.id}
                className={`flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={
                    isUser
                      ? 'max-w-[92%] px-3 py-2 rounded-2xl rounded-tr-sm bg-brown-600 text-white text-xs space-y-1.5'
                      : 'max-w-[98%] px-3 py-2.5 rounded-2xl rounded-tl-sm bg-white dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700/80 text-zinc-800 dark:text-zinc-100 text-xs'
                  }
                >
                  {m.highlightQuote && (
                    <div className="text-[10px] italic opacity-90 border-l-2 border-white/60 pl-2">
                      “{m.highlightQuote.slice(0, 220)}
                      {m.highlightQuote.length > 220 ? '…' : ''}”
                    </div>
                  )}
                  {isUser ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  ) : (
                    <div className="prose prose-xs dark:prose-invert max-w-none leading-relaxed">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                    </div>
                  )}
                </div>

                {!isUser && m.citedMethodology && m.citedMethodology.length > 0 && (
                  <div className="max-w-[98%] w-full px-1">
                    <button
                      type="button"
                      onClick={() => setExpandedCiteId(isExpanded ? null : m.id)}
                      className="flex items-center gap-1 text-[10px] text-brown-600 dark:text-brown-300 hover:underline"
                    >
                      <ScrollText className="w-3 h-3" />
                      <span>
                        Constituição consultada ({m.citedMethodology.length}{' '}
                        {m.citedMethodology.length === 1 ? 'trecho' : 'trechos'})
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                    </button>
                    {isExpanded && (
                      <div className="mt-1 space-y-1">
                        {m.citedMethodology.map((c, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded bg-brown-500/10 border border-brown-500/20 text-[10px]"
                          >
                            <div className="font-mono font-semibold text-brown-700 dark:text-brown-300">
                              {c.filename}
                              {c.pageHint ? ` · ${c.pageHint}` : ''}
                            </div>
                            <p className="text-zinc-600 dark:text-zinc-300 mt-0.5 line-clamp-3">
                              {c.excerpt}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-zinc-500 px-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-brown-500" />
            <span>Consultando base metodológica e pensando criticamente...</span>
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-700 dark:text-red-300 space-y-2">
            <div className="prose prose-xs dark:prose-invert max-w-none">
              <ReactMarkdown>{error.text}</ReactMarkdown>
            </div>
            {error.missingKey && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-medium"
              >
                Abrir Configurações
              </button>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="shrink-0 p-2.5 border-t border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 space-y-2">
        {pendingQuote && (
          <div className="p-2 rounded-lg bg-brown-500/10 border border-brown-500/30 flex items-start justify-between gap-2">
            <p className="text-[10px] text-brown-800 dark:text-brown-200 italic line-clamp-2">
              Trecho anexado: “{pendingQuote.quote}”
            </p>
            <button
              type="button"
              onClick={onClearPendingQuote}
              className="text-brown-600 hover:text-brown-800 shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-end gap-1.5"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            rows={2}
            placeholder="Pergunte ao Bruxo Cientista... (Enter envia)"
            className="flex-1 resize-none px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 focus:outline-none focus:ring-1 focus:ring-brown-500"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="p-2 rounded-lg bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-40 shrink-0"
            title="Enviar pergunta"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}
