'use client';

import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Search,
  Star,
  Unlock,
} from 'lucide-react';
import { useState } from 'react';
import { cn, evidenceLevelBadgeClass, formatAuthorsShort } from '@/lib/utils';
import type { Article, Folder, ScientificSearchResult } from '@/types';

interface DiscoverViewProps {
  folders: Folder[];
  defaultFolderId: string;
  onImported: (article: Article, pdfDownloaded: boolean) => void;
}

export function DiscoverView({
  folders,
  defaultFolderId,
  onImported,
}: DiscoverViewProps) {
  const [query, setQuery] = useState('');
  const [evidenceFilter, setEvidenceFilter] = useState<'all' | 'synthesis' | 'rct' | 'consensus'>('all');
  const [highImpactOnly, setHighImpactOnly] = useState(false);
  const [openAccessOnly, setOpenAccessOnly] = useState(false);
  const [yearFrom, setYearFrom] = useState('');
  const [targetFolderId, setTargetFolderId] = useState(
    defaultFolderId !== 'all' ? defaultFolderId : ''
  );

  const [results, setResults] = useState<ScientificSearchResult[]>([]);
  const [sourcesStatus, setSourcesStatus] = useState<
    Record<string, { ok: boolean; count: number }> | null
  >(null);
  const [searching, setSearching] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          evidenceFilter,
          highImpactOnly,
          openAccessOnly,
          yearFrom: yearFrom ? Number(yearFrom) : null,
        }),
      });
      const data = (await res.json()) as {
        results?: ScientificSearchResult[];
        sourcesStatus?: Record<string, { ok: boolean; count: number }>;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Erro ao buscar artigos.');
        return;
      }
      setResults(data.results || []);
      setSourcesStatus(data.sourcesStatus || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro de rede na busca científica.');
    } finally {
      setSearching(false);
    }
  };

  const handleImport = async (item: ScientificSearchResult) => {
    setImportingKey(item.key);
    setNotice(null);
    try {
      const res = await fetch('/api/articles/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          result: item,
          folderId: targetFolderId || null,
        }),
      });
      const data = (await res.json()) as {
        article?: Article;
        pdfDownloaded?: boolean;
        alreadyExisted?: boolean;
        error?: string;
      };
      if (!res.ok || !data.article) {
        setError(data.error || 'Falha ao importar artigo.');
        return;
      }
      setResults((prev) =>
        prev.map((r) =>
          r.key === item.key
            ? { ...r, alreadyInLibrary: true, libraryArticleId: data.article!.id }
            : r
        )
      );
      setNotice(
        data.alreadyExisted
          ? 'Artigo já estava na biblioteca — abrindo registro.'
          : data.pdfDownloaded
            ? 'Artigo importado com PDF de acesso aberto baixado automaticamente!'
            : 'Metadados importados! Como não há PDF aberto automático, copie o DOI ou arraste o PDF local no leitor.'
      );
      onImported(data.article, Boolean(data.pdfDownloaded));
    } finally {
      setImportingKey(null);
    }
  };

  const copyDoi = (key: string, doi: string) => {
    navigator.clipboard.writeText(doi);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const suggestions = [
    'GLP-1 obesity meta-analysis',
    'creatine resistance training ISSN position stand',
    'social media mental health systematic review',
    'endurance triathlon carbohydrate fueling',
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-obsidian-950">
      {/* Search Header */}
      <div className="shrink-0 p-4 border-b border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Buscador Científico Inteligente
          </h2>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            PubMed/PMC + OpenAlex + Semantic Scholar + resolução automática de PDF aberto via Unpaywall
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex: semaglutide body composition meta-analysis, hyrox endurance..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 focus:outline-none focus:ring-1 focus:ring-brown-500"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Buscar
          </button>
        </form>

        {/* Smart Filters */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {[
            { id: 'all', label: 'Todos (ranqueados)' },
            { id: 'synthesis', label: 'Revisões Sist. & Meta-análises' },
            { id: 'rct', label: 'ECRs + Sínteses' },
            { id: 'consensus', label: 'Consensos (ISSN/ACSM/WHO/AHA/ABESO)' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setEvidenceFilter(f.id as typeof evidenceFilter)}
              className={cn(
                'px-2.5 py-1 rounded-full border transition-colors',
                evidenceFilter === f.id
                  ? 'bg-brown-500/15 border-brown-500/40 text-brown-700 dark:text-brown-300 font-medium'
                  : 'border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-400 hover:border-brown-500/30'
              )}
            >
              {f.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setHighImpactOnly((v) => !v)}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded-full border transition-colors',
              highImpactOnly
                ? 'bg-alchemy-500/15 border-alchemy-500/40 text-amber-700 dark:text-amber-300 font-medium'
                : 'border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-400'
            )}
          >
            <Star className="w-3 h-3" /> Alto Impacto
          </button>

          <button
            type="button"
            onClick={() => setOpenAccessOnly((v) => !v)}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded-full border transition-colors',
              openAccessOnly
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300 font-medium'
                : 'border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-400'
            )}
          >
            <Unlock className="w-3 h-3" /> Acesso Aberto
          </button>

          <input
            type="number"
            min={1950}
            max={2030}
            value={yearFrom}
            onChange={(e) => setYearFrom(e.target.value)}
            placeholder="Ano ≥"
            className="w-20 px-2 py-1 rounded-full border border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-850 text-[11px]"
          />

          <select
            value={targetFolderId}
            onChange={(e) => setTargetFolderId(e.target.value)}
            className="ml-auto px-2 py-1 rounded-full border border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-850 text-[11px]"
            title="Pasta de destino ao importar"
          >
            <option value="">Importar sem pasta</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                Pasta: {f.name}
              </option>
            ))}
          </select>
        </div>

        {sourcesStatus && (
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-500 font-mono">
            {Object.entries(sourcesStatus).map(([src, st]) => (
              <span
                key={src}
                className={cn(
                  'px-1.5 py-0.5 rounded border',
                  st.ok
                    ? 'border-brown-500/30 text-brown-700 dark:text-brown-300 bg-brown-500/5'
                    : 'border-amber-500/30 text-amber-600 bg-amber-500/5'
                )}
              >
                {src}: {st.ok ? `${st.count}` : 'offline/limite'}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-brown-500/10 border border-brown-500/30 text-xs text-brown-700 dark:text-brown-300">
            {notice}
          </div>
        )}

        {results.length === 0 && !searching ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-xs text-zinc-500">
              Experimente buscar temas prioritários (em inglês costuma retornar resultados mais completos nas APIs internacionais):
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 max-w-xl mx-auto">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQuery(s)}
                  className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 hover:border-brown-500/50 text-zinc-700 dark:text-zinc-300"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          results.map((item) => {
            const expanded = expandedKey === item.key;
            return (
              <article
                key={item.key}
                className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {formatAuthorsShort(item.authors)}
                      {item.year ? ` · ${item.year}` : ''}
                      {item.journal ? ` · ${item.journal}` : ''}
                      {item.citationCount !== null ? ` · ${item.citationCount} citações` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={importingKey === item.key}
                    onClick={() => handleImport(item)}
                    className={cn(
                      'shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                      item.alreadyInLibrary
                        ? 'bg-zinc-200 dark:bg-obsidian-800 text-zinc-700 dark:text-zinc-300'
                        : 'bg-brown-600 hover:bg-brown-500 text-white'
                    )}
                  >
                    {importingKey === item.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : item.alreadyInLibrary ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {item.alreadyInLibrary ? 'Abrir' : 'Importar'}
                  </button>
                </div>

                {/* Badges */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full border font-medium',
                      evidenceLevelBadgeClass(item.evidenceLevel)
                    )}
                  >
                    {item.studyType}
                  </span>
                  {item.isHighImpact && (
                    <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-alchemy-500/40 bg-alchemy-500/15 text-amber-700 dark:text-amber-300 font-medium">
                      <Star className="w-2.5 h-2.5 fill-current" /> Alto Impacto
                    </span>
                  )}
                  {item.consensusOrg && (
                    <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-brown-500/40 bg-brown-500/15 text-brown-700 dark:text-brown-300 font-medium">
                      <Award className="w-2.5 h-2.5" /> {item.consensusOrg}
                    </span>
                  )}
                  {item.isOpenAccess && (
                    <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      <Unlock className="w-2.5 h-2.5" /> Acesso Aberto
                    </span>
                  )}
                  {item.sources.map((s) => (
                    <span
                      key={s}
                      className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-obsidian-800 text-zinc-500 font-mono"
                    >
                      {s}
                    </span>
                  ))}
                  <span className="ml-auto text-zinc-400 font-mono">
                    score {item.qualityScore}
                  </span>
                </div>

                {/* Abstract */}
                {item.abstract && (
                  <div className="text-xs text-zinc-600 dark:text-zinc-300 font-serif leading-relaxed">
                    <p className={expanded ? '' : 'line-clamp-3'}>{item.abstract}</p>
                    <button
                      type="button"
                      onClick={() => setExpandedKey(expanded ? null : item.key)}
                      className="text-[11px] font-sans text-brown-600 dark:text-brown-400 hover:underline mt-0.5"
                    >
                      {expanded ? 'Mostrar menos' : 'Ler resumo completo'}
                    </button>
                  </div>
                )}

                {/* DOI / External */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px]">
                  {item.doi && (
                    <button
                      type="button"
                      onClick={() => copyDoi(item.key, item.doi!)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-200 dark:border-obsidian-700 hover:border-brown-500/50 font-mono"
                    >
                      {copiedKey === item.key ? (
                        <Check className="w-3 h-3 text-brown-500" />
                      ) : (
                        <Copy className="w-3 h-3 text-zinc-400" />
                      )}
                      DOI: {item.doi}
                    </button>
                  )}
                  {item.sourceUrl && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-zinc-500 hover:text-brown-500"
                    >
                      <ExternalLink className="w-3 h-3" /> Ver na fonte
                    </a>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
