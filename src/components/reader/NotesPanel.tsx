'use client';

import { Check, Download, Eye, FileDown, Pencil, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  buildArticleNotesMarkdown,
  triggerMarkdownDownload,
} from '@/lib/markdown-export';
import type { Article, Highlight } from '@/types';

interface NotesPanelProps {
  article: Article;
  highlights: Highlight[];
  onSaved: (article: Article) => void;
}

export function NotesPanel({ article, highlights, onSaved }: NotesPanelProps) {
  const [content, setContent] = useState(article.notesMd || '');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setContent(article.notesMd || '');
    setSavedAt(null);
  }, [article.id, article.notesMd]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notesMd: content }),
      });
      if (res.ok) {
        const data = (await res.json()) as { article: Article };
        onSaved(data.article);
        setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImportHighlights = () => {
    if (highlights.length === 0) return;
    const snippet = highlights
      .map(
        (h) =>
          `> "${h.quote}"\n> — *Página ${h.pageNumber}*${h.note ? `\n\n**Nota:** ${h.note}` : ''}`
      )
      .join('\n\n---\n\n');
    setContent((prev) => (prev ? `${prev}\n\n## Grifos Importados\n\n${snippet}` : `## Grifos Importados\n\n${snippet}`));
    setMode('edit');
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-obsidian-900 overflow-hidden">
      <div className="shrink-0 h-10 px-3 flex items-center justify-between border-b border-zinc-200 dark:border-obsidian-700/70">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
              mode === 'edit'
                ? 'bg-brown-500/15 text-brown-700 dark:text-brown-300'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            Editar (.md)
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
              mode === 'preview'
                ? 'bg-brown-500/15 text-brown-700 dark:text-brown-300'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Visualizar
          </button>
        </div>

        <div className="flex items-center gap-2">
          {highlights.length > 0 && (
            <button
              type="button"
              onClick={handleImportHighlights}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-zinc-200 dark:border-obsidian-700 hover:bg-zinc-100 dark:hover:bg-obsidian-800"
            >
              <FileDown className="w-3 h-3" />
              Inserir grifos ({highlights.length})
            </button>
          )}
          {savedAt && (
            <span className="text-[10px] text-brown-600 dark:text-brown-400 flex items-center gap-0.5">
              <Check className="w-3 h-3" /> {savedAt}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              const md = buildArticleNotesMarkdown(article, content, highlights);
              triggerMarkdownDownload(`${article.title}-notas`, md);
            }}
            title="Baixar notas e grifos em arquivo Markdown (.md)"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-zinc-200 dark:border-obsidian-700 hover:bg-zinc-100 dark:hover:bg-obsidian-800"
          >
            <Download className="w-3 h-3" />
            Exportar .md
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar Markdown'}
          </button>
        </div>
      </div>

      {article.notesMdPath && (
        <div className="px-3 py-1 bg-zinc-50 dark:bg-obsidian-850 border-b border-zinc-200 dark:border-obsidian-700/60 text-[10px] font-mono text-zinc-500 truncate">
          Arquivo portátil: {article.notesMdPath}
        </div>
      )}

      <div className="flex-1 overflow-auto p-4">
        {mode === 'edit' ? (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`# Minhas Anotações — ${article.title}\n\nEscreva em Markdown limpo (compatível com Obsidian).\n\n- Principais dúvidas estatísticas:\n- O que conectar com outros estudos:\n- Ideias para divulgação científica:`}
            className="w-full h-full min-h-[320px] resize-none bg-transparent font-mono text-sm leading-relaxed text-zinc-800 dark:text-zinc-100 focus:outline-none placeholder:text-zinc-400"
          />
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none font-serif">
            {content ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            ) : (
              <p className="text-zinc-400 italic font-sans">Nenhuma nota escrita ainda.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
