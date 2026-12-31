'use client';

import {
  BookOpen,
  Check,
  Copy,
  FileCheck2,
  FileText,
  FolderPlus,
  Languages,
  Loader2,
  NotebookPen,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { CriticalAnalysisPanel } from '@/components/analysis/CriticalAnalysisPanel';
import { BruxoIcon } from '@/components/ui/BruxoIcon';
import { createClient } from '@/lib/supabase/client';
import { cn, evidenceLevelBadgeClass, formatAuthorsShort } from '@/lib/utils';
import type { Article, Folder, FolderSuggestionResult, Highlight } from '@/types';
import { NotesPanel } from './NotesPanel';

const AREA_OPTIONS = [
  'Saúde, Metabolismo e Clínica',
  'Mente, Comportamento e Sociedade',
  'Esportes e Performance',
  'Outros Temas',
];

const PdfReader = dynamic(() => import('./PdfReader').then((m) => m.PdfReader), {
  ssr: false,
  loading: () => (
    <div className="h-full flex items-center justify-center text-xs text-zinc-500">
      Inicializando leitor de PDF local...
    </div>
  ),
});

interface ArticleWorkspaceProps {
  article: Article | null;
  folders: Folder[];
  onArticleUpdated: (article: Article) => void;
  onArticleDeleted: (articleId: string) => void;
  onCreateFolder: (name: string, areaGroup: string) => Promise<Folder | null>;
  onSendToChat: (quote: string, presetQuestion?: string) => void;
  onOpenDiscover: () => void;
  onOpenSettings: () => void;
}

export function ArticleWorkspace({
  article,
  folders,
  onArticleUpdated,
  onArticleDeleted,
  onCreateFolder,
  onSendToChat,
  onOpenDiscover,
  onOpenSettings,
}: ArticleWorkspaceProps) {
  const [subTab, setSubTab] = useState<'pdf' | 'notes' | 'analysis'>('pdf');
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [copiedDoi, setCopiedDoi] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [showTagInput, setShowTagInput] = useState(false);
  const [attachingPdf, setAttachingPdf] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [showPt, setShowPt] = useState(false);
  const [translations, setTranslations] = useState<
    Record<string, { titlePt: string; abstractPt: string | null }>
  >({});
  const [suggestingFolder, setSuggestingFolder] = useState(false);
  const [folderSuggestion, setFolderSuggestion] =
    useState<FolderSuggestionResult | null>(null);
  const [newSuggestedName, setNewSuggestedName] = useState('');
  const [newSuggestedArea, setNewSuggestedArea] = useState('Outros Temas');
  const [creatingSuggestedFolder, setCreatingSuggestedFolder] = useState(false);
  const attachInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShowPt(false);
    setFolderSuggestion(null);
  }, [article?.id]);

  useEffect(() => {
    if (!article) {
      setHighlights([]);
      return;
    }
    fetch(`/api/articles/${article.id}/highlights`)
      .then((r) => r.json())
      .then((d: { highlights?: Highlight[] }) => setHighlights(d.highlights || []))
      .catch(() => setHighlights([]));
  }, [article?.id]);

  if (!article) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-zinc-50 dark:bg-obsidian-950">
        <div className="max-w-md space-y-4">
          <div className="flex justify-center">
            <BruxoIcon size="lg" />
          </div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Bem-vindo ao Bruxo Cientista
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Selecione um artigo na biblioteca à esquerda, arraste um PDF diretamente para a barra lateral ou use o <strong>Buscador Científico</strong> para descobrir revisões sistemáticas, meta-análises e ECRs de alto impacto.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenDiscover}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white"
            >
              Abrir Buscador Científico
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-zinc-300 dark:border-obsidian-700 hover:bg-zinc-100 dark:hover:bg-obsidian-800"
            >
              Configurar Claude / IA
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleCopyDoi = () => {
    if (!article.doi) return;
    navigator.clipboard.writeText(article.doi);
    setCopiedDoi(true);
    setTimeout(() => setCopiedDoi(false), 1800);
  };

  const handleFolderChange = async (folderId: string) => {
    const res = await fetch(`/api/articles/${article.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId: folderId || null }),
    });
    if (res.ok) {
      const data = (await res.json()) as { article: Article };
      onArticleUpdated(data.article);
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim();
    if (!cleaned) return;
    const tagNames = Array.from(new Set([...article.tags.map((t) => t.name), cleaned]));
    const res = await fetch(`/api/articles/${article.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tagNames }),
    });
    if (res.ok) {
      const data = (await res.json()) as { article: Article };
      onArticleUpdated(data.article);
      setNewTag('');
      setShowTagInput(false);
    }
  };

  const handleRemoveTag = async (tagName: string) => {
    const tagNames = article.tags.map((t) => t.name).filter((n) => n !== tagName);
    const res = await fetch(`/api/articles/${article.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tagNames }),
    });
    if (res.ok) {
      const data = (await res.json()) as { article: Article };
      onArticleUpdated(data.article);
    }
  };

  const handleAttachPdf = async (file: File) => {
    setAttachingPdf(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.alert('Sua sessão expirou. Faça login novamente.');
        return;
      }
      const storagePath = `${user.id}/${article.id}.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from('article-pdfs')
        .upload(storagePath, file, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (uploadErr) {
        window.alert(`Erro ao enviar PDF: ${uploadErr.message}`);
        return;
      }
      const res = await fetch(`/api/articles/${article.id}/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storagePath }),
      });
      if (res.ok) {
        const data = (await res.json()) as { article: Article };
        onArticleUpdated(data.article);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(err.error || 'Erro ao vincular PDF.');
      }
    } finally {
      setAttachingPdf(false);
    }
  };

  const handleSuggestFolder = async () => {
    setSuggestingFolder(true);
    try {
      const res = await fetch('/api/folders/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: article.title,
          abstract: article.abstract,
          concepts: article.concepts,
          journal: article.journal,
          studyType: article.studyType,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as FolderSuggestionResult;
      setFolderSuggestion(data);
      if (data.newFolderSuggestion) {
        setNewSuggestedName(data.newFolderSuggestion.name);
        setNewSuggestedArea(data.newFolderSuggestion.areaGroup);
      }
    } finally {
      setSuggestingFolder(false);
    }
  };

  const handleCreateAndApplyFolder = async () => {
    const cleaned = newSuggestedName.trim();
    if (!cleaned) return;
    setCreatingSuggestedFolder(true);
    try {
      const created = await onCreateFolder(cleaned, newSuggestedArea);
      if (created) {
        await handleFolderChange(created.id);
        setFolderSuggestion(null);
      }
    } finally {
      setCreatingSuggestedFolder(false);
    }
  };

  const handleQuickAddSuggestedTag = async (tagName: string) => {
    const cleaned = tagName.trim();
    if (!cleaned) return;
    if (article.tags.some((t) => t.name.toLowerCase() === cleaned.toLowerCase())) return;
    const tagNames = Array.from(new Set([...article.tags.map((t) => t.name), cleaned]));
    const res = await fetch(`/api/articles/${article.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tagNames }),
    });
    if (res.ok) {
      const data = (await res.json()) as { article: Article };
      onArticleUpdated(data.article);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Remover "${article.title}" da sua biblioteca local?`)) return;
    const res = await fetch(`/api/articles/${article.id}`, { method: 'DELETE' });
    if (res.ok) {
      onArticleDeleted(article.id);
    }
  };

  const currentTr = translations[article.id];
  const displayTitle = showPt && currentTr ? currentTr.titlePt : article.title;
  const displayAbstract =
    showPt && currentTr ? currentTr.abstractPt ?? article.abstract : article.abstract;

  const handleToggleTranslate = async () => {
    if (translations[article.id]) {
      setShowPt((v) => !v);
      return;
    }
    setTranslating(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              id: article.id,
              title: article.title,
              abstract: article.abstract,
            },
          ],
        }),
      });
      const data = (await res.json()) as {
        translations?: Record<string, { titlePt: string; abstractPt: string | null }>;
        error?: string;
      };
      if (!res.ok) {
        window.alert(data.error || 'Erro ao traduzir para PT-BR.');
        return;
      }
      if (data.translations?.[article.id]) {
        setTranslations((prev) => ({ ...prev, ...data.translations }));
        setShowPt(true);
      }
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-white dark:bg-obsidian-900">
      {/* Article Metadata Header */}
      <div className="shrink-0 px-4 pt-3 pb-2 border-b border-zinc-200 dark:border-obsidian-700/80 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100 line-clamp-2">
              {article.isHighImpact && (
                <Star className="w-3.5 h-3.5 inline fill-alchemy-400 text-alchemy-400 mr-1 -mt-0.5" />
              )}
              {displayTitle}
            </h1>
            {showPt && currentTr && currentTr.titlePt !== article.title && (
              <p className="text-[10px] text-zinc-400 italic truncate mt-0.5">
                Original: {article.title}
              </p>
            )}
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {formatAuthorsShort(article.authors)}
              {article.year ? ` · ${article.year}` : ''}
              {article.journal ? ` · ${article.journal}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={translating}
              onClick={handleToggleTranslate}
              title={showPt ? 'Ver título e resumo originais' : 'Traduzir título e resumo para PT-BR'}
              className={cn(
                'flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors',
                showPt
                  ? 'border-brown-500/40 bg-brown-500/15 text-brown-700 dark:text-brown-200'
                  : 'border-zinc-200 dark:border-obsidian-700 text-zinc-500 dark:text-zinc-300 hover:border-brown-500/40'
              )}
            >
              {translating ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Languages className="w-3 h-3" />
              )}
              <span>{showPt ? 'EN' : 'PT-BR'}</span>
            </button>
            <button
              type="button"
              onClick={handleDelete}
              title="Remover artigo"
              className="p-1.5 rounded text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Metadata pills + folder + tags */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          {article.studyType && (
            <span
              className={cn(
                'px-2 py-0.5 rounded-full border font-medium',
                evidenceLevelBadgeClass(article.evidenceLevel)
              )}
            >
              {article.studyType}
            </span>
          )}

          {article.doi && (
            <button
              type="button"
              onClick={handleCopyDoi}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-850 hover:border-brown-500/40 font-mono"
            >
              {copiedDoi ? (
                <Check className="w-3 h-3 text-brown-500" />
              ) : (
                <Copy className="w-3 h-3 text-zinc-400" />
              )}
              <span>{article.doi}</span>
            </button>
          )}

          <select
            value={article.folderId || ''}
            onChange={(e) => handleFolderChange(e.target.value)}
            className="px-2 py-0.5 rounded-full border border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-850 text-[10px]"
          >
            <option value="">Sem pasta temática</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={suggestingFolder}
            onClick={handleSuggestFolder}
            title="Sugerir pastas compatíveis ou criar uma nova pasta temática"
            className={cn(
              'flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium transition-colors',
              !article.folderId
                ? 'border-brown-500/50 bg-brown-500/15 text-brown-700 dark:text-brown-200 hover:bg-brown-500/25'
                : 'border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-850 text-zinc-600 dark:text-zinc-300 hover:border-brown-500/40'
            )}
          >
            {suggestingFolder ? (
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
            ) : (
              <Sparkles className="w-2.5 h-2.5 text-brown-400" />
            )}
            <span>Sugerir pasta</span>
          </button>

          {article.tags.map((t) => (
            <span
              key={t.id}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-brown-500/15 text-brown-700 dark:text-brown-300"
            >
              #{t.name}
              <button type="button" onClick={() => handleRemoveTag(t.name)}>
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}

          {showTagInput ? (
            <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="tag..."
                autoFocus
                className="w-24 px-1.5 py-0.5 text-[10px] rounded border border-brown-500/40 bg-white dark:bg-obsidian-900"
              />
              <button type="submit" className="text-brown-500 text-[10px] font-semibold">
                OK
              </button>
              <button
                type="button"
                onClick={() => setShowTagInput(false)}
                className="text-zinc-400 text-[10px]"
              >
                ×
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowTagInput(true)}
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border border-dashed border-zinc-300 dark:border-obsidian-600 text-zinc-500 hover:text-brown-400"
            >
              <Plus className="w-2.5 h-2.5" />
              Tag
            </button>
          )}
        </div>

        {/* Painel de sugestão inteligente de pastas */}
        {folderSuggestion && (
          <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-850 border border-brown-500/35 space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-brown-700 dark:text-brown-200">
                <Sparkles className="w-3.5 h-3.5 text-brown-400" />
                Sugestão de organização
                {folderSuggestion.source === 'local' && (
                  <span className="text-[9px] font-normal text-zinc-400">(análise local)</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setFolderSuggestion(null)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {folderSuggestion.matchedFolders.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] text-zinc-500">Pastas existentes compatíveis (clique para mover):</p>
                <div className="flex flex-wrap gap-1.5">
                  {folderSuggestion.matchedFolders.map((m) => (
                    <button
                      key={m.folderId}
                      type="button"
                      onClick={async () => {
                        await handleFolderChange(m.folderId);
                        setFolderSuggestion(null);
                      }}
                      title={m.reason}
                      className={cn(
                        'flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium transition-colors',
                        article.folderId === m.folderId
                          ? 'bg-brown-600 text-white border-brown-600'
                          : 'bg-white dark:bg-obsidian-900 border-brown-500/35 text-zinc-800 dark:text-zinc-200 hover:bg-brown-500/15'
                      )}
                    >
                      <span>{m.folderName}</span>
                      <span className="text-[9px] opacity-70">
                        ({m.confidence === 'alta' ? 'alta' : 'média'})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {folderSuggestion.newFolderSuggestion && (
              <div className="p-2 rounded-lg bg-white dark:bg-obsidian-900 border border-dashed border-brown-500/40 space-y-1.5">
                <p className="text-[10px] font-medium text-brown-700 dark:text-brown-300 flex items-center gap-1">
                  <FolderPlus className="w-3 h-3" />
                  Sugestão de nova pasta:
                </p>
                <p className="text-[10px] text-zinc-500">
                  {folderSuggestion.newFolderSuggestion.reason}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={newSuggestedName}
                    onChange={(e) => setNewSuggestedName(e.target.value)}
                    className="flex-1 min-w-[140px] px-2 py-1 text-[11px] rounded bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700"
                  />
                  <select
                    value={newSuggestedArea}
                    onChange={(e) => setNewSuggestedArea(e.target.value)}
                    className="px-2 py-1 text-[10px] rounded bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700"
                  >
                    {AREA_OPTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={creatingSuggestedFolder || !newSuggestedName.trim()}
                    onClick={handleCreateAndApplyFolder}
                    className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
                  >
                    {creatingSuggestedFolder ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FolderPlus className="w-3 h-3" />
                    )}
                    Criar e aplicar
                  </button>
                </div>
              </div>
            )}

            {folderSuggestion.suggestedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-zinc-500 mr-1">Tags sugeridas:</span>
                {folderSuggestion.suggestedTags.map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => handleQuickAddSuggestedTag(tg)}
                    className="px-1.5 py-0.5 rounded-full text-[10px] border border-brown-500/30 bg-brown-500/10 text-brown-700 dark:text-brown-300 hover:bg-brown-500/20"
                  >
                    + #{tg}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Sub-tabs */}
        <div className="flex items-center gap-1 pt-1">
          <button
            type="button"
            onClick={() => setSubTab('pdf')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-t-md text-xs font-medium border-b-2 transition-colors',
              subTab === 'pdf'
                ? 'border-brown-500 text-brown-700 dark:text-brown-300'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            PDF {article.hasPdf ? '' : '(anexar)'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('notes')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-t-md text-xs font-medium border-b-2 transition-colors',
              subTab === 'notes'
                ? 'border-brown-500 text-brown-700 dark:text-brown-300'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            )}
          >
            <NotebookPen className="w-3.5 h-3.5" />
            Notas (Markdown)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analysis')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-t-md text-xs font-medium border-b-2 transition-colors',
              subTab === 'analysis'
                ? 'border-brown-500 text-brown-700 dark:text-brown-300'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            )}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Ficha Crítica
            {article.analysis && (
              <span className="w-1.5 h-1.5 rounded-full bg-brown-500" />
            )}
          </button>
        </div>
      </div>

      {/* Sub-tab body */}
      <div className="flex-1 overflow-hidden">
        {subTab === 'pdf' &&
          (article.hasPdf ? (
            <PdfReader
              articleId={article.id}
              highlights={highlights}
              onHighlightsChange={setHighlights}
              onSendToChat={onSendToChat}
            />
          ) : (
            <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-obsidian-950 flex flex-col items-center justify-center gap-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f && f.type === 'application/pdf') await handleAttachPdf(f);
                }}
                className={cn(
                  'w-full max-w-lg p-8 rounded-2xl border-2 border-dashed text-center space-y-3 transition-colors bg-white dark:bg-obsidian-900',
                  dragActive
                    ? 'border-brown-500 bg-brown-500/5'
                    : 'border-zinc-300 dark:border-obsidian-700'
                )}
              >
                <Upload className="w-8 h-8 mx-auto text-brown-500" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  PDF não está em Acesso Aberto
                </h3>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Não encontramos um PDF aberto automaticamente via Unpaywall/PMC/OpenAlex. Copie o DOI abaixo para obter o artigo ou <strong>arraste o PDF</strong> do seu computador aqui para vinculá-lo imediatamente aos metadados.
                </p>

                {article.doi && (
                  <button
                    type="button"
                    onClick={handleCopyDoi}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 font-mono text-xs hover:border-brown-500/50"
                  >
                    <span>DOI: {article.doi}</span>
                    {copiedDoi ? (
                      <Check className="w-3.5 h-3.5 text-brown-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                <div>
                  <input
                    ref={attachInputRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) await handleAttachPdf(f);
                    }}
                  />
                  <button
                    type="button"
                    disabled={attachingPdf}
                    onClick={() => attachInputRef.current?.click()}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
                  >
                    {attachingPdf ? 'Anexando e extraindo texto...' : 'Selecionar PDF do computador'}
                  </button>
                </div>
              </div>

              {article.abstract && (
                <div className="w-full max-w-2xl p-4 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    <BookOpen className="w-3.5 h-3.5 text-brown-500" />
                    Resumo Disponível
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 font-serif">
                    {displayAbstract}
                  </p>
                </div>
              )}
            </div>
          ))}

        {subTab === 'notes' && (
          <NotesPanel article={article} highlights={highlights} onSaved={onArticleUpdated} />
        )}

        {subTab === 'analysis' && (
          <CriticalAnalysisPanel
            article={article}
            onUpdated={onArticleUpdated}
            onOpenSettings={onOpenSettings}
          />
        )}
      </div>
    </div>
  );
}
