'use client';

import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FolderPlus,
  HelpCircle,
  History,
  Languages,
  Loader2,
  Search,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn, evidenceLevelBadgeClass, formatAuthorsShort } from '@/lib/utils';
import type {
  Article,
  Folder,
  FolderSuggestionResult,
  ScientificSearchResult,
  SearchHistoryEntry,
} from '@/types';

interface DiscoverViewProps {
  folders: Folder[];
  defaultFolderId: string;
  onCreateFolder: (name: string, areaGroup: string) => Promise<Folder | null>;
  onImported: (article: Article, pdfDownloaded: boolean) => void;
}

interface TranslationEntry {
  titlePt: string;
  abstractPt: string | null;
}

const SUGGESTION_GROUPS = [
  {
    label: 'Saúde, Metabolismo & Clínica',
    items: [
      'GLP-1 GIP obesity weight loss meta-analysis',
      'semaglutide lean mass preservation randomized trial',
      'binge eating disorder nutrition intervention systematic review',
      'ultra-processed foods metabolic health cohort',
    ],
  },
  {
    label: 'Mente, Comportamento & Sociedade',
    items: [
      'social media adolescents mental health systematic review',
      'dopamine reward prediction error habit formation',
      'cognitive behavioral therapy eating behavior obesity',
      'evolutionary neuroscience stress decision making',
    ],
  },
  {
    label: 'Esportes & Performance',
    items: [
      'creatine resistance training ISSN position stand',
      'endurance triathlon carbohydrate fueling guidelines',
      'caffeine endurance cycling running meta-analysis',
      'concurrent training hypertrophy VO2max systematic review',
    ],
  },
];

export function DiscoverView({
  folders,
  defaultFolderId,
  onCreateFolder,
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
  const [showGuide, setShowGuide] = useState(false);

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

  // Translation state (PT-BR)
  const [translations, setTranslations] = useState<Record<string, TranslationEntry>>({});
  const [showPtByKey, setShowPtByKey] = useState<Record<string, boolean>>({});
  const [translatingAll, setTranslatingAll] = useState(false);
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);

  // Smart folder suggestions per result card
  const [folderSuggestions, setFolderSuggestions] = useState<
    Record<string, FolderSuggestionResult>
  >({});
  const [suggestingKey, setSuggestingKey] = useState<string | null>(null);
  const [creatingFolderKey, setCreatingFolderKey] = useState<string | null>(null);

  // Persistent search history
  const [showHistory, setShowHistory] = useState(false);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([]);

  useEffect(() => {
    fetch('/api/search/history')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { history?: SearchHistoryEntry[] } | null) => {
        if (d?.history) setSearchHistory(d.history);
      })
      .catch(() => {});
  }, []);

  const runSearch = async (
    queryOverride?: string,
    filterOverride?: {
      evidenceFilter?: 'all' | 'synthesis' | 'rct' | 'consensus';
      highImpactOnly?: boolean;
      openAccessOnly?: boolean;
      yearFrom?: string;
    }
  ) => {
    const finalQuery = (queryOverride ?? query).trim();
    if (!finalQuery) return;
    const ef = filterOverride?.evidenceFilter ?? evidenceFilter;
    const hi = filterOverride?.highImpactOnly ?? highImpactOnly;
    const oa = filterOverride?.openAccessOnly ?? openAccessOnly;
    const yf = filterOverride?.yearFrom ?? yearFrom;

    if (queryOverride !== undefined) setQuery(queryOverride);
    if (filterOverride) {
      setEvidenceFilter(ef);
      setHighImpactOnly(hi);
      setOpenAccessOnly(oa);
      setYearFrom(yf);
    }

    setSearching(true);
    setError(null);
    setNotice(null);
    setTranslations({});
    setShowPtByKey({});
    setShowHistory(false);
    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: finalQuery,
          evidenceFilter: ef,
          highImpactOnly: hi,
          openAccessOnly: oa,
          yearFrom: yf ? Number(yf) : null,
        }),
      });
      const data = (await res.json()) as {
        results?: ScientificSearchResult[];
        sourcesStatus?: Record<string, { ok: boolean; count: number }>;
        history?: SearchHistoryEntry[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Erro ao buscar artigos.');
        return;
      }
      setResults(data.results || []);
      setSourcesStatus(data.sourcesStatus || null);
      if (data.history) setSearchHistory(data.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro de rede na busca científica.');
    } finally {
      setSearching(false);
    }
  };

  const handleDeleteHistoryItem = async (id: string) => {
    const res = await fetch(`/api/search/history?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = (await res.json()) as { history?: SearchHistoryEntry[] };
      if (data.history) setSearchHistory(data.history);
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Limpar todo o histórico de buscas científicas?')) return;
    const res = await fetch('/api/search/history', { method: 'DELETE' });
    if (res.ok) setSearchHistory([]);
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await runSearch();
  };

  const translateItems = async (itemsToTranslate: ScientificSearchResult[]) => {
    const payload = itemsToTranslate.slice(0, 15).map((item) => ({
      id: item.key,
      title: item.title,
      abstract: item.abstract,
    }));

    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: payload }),
    });
    const data = (await res.json()) as {
      translations?: Record<string, TranslationEntry>;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'Não foi possível traduzir agora.');
    }
    return data.translations || {};
  };

  const handleTranslateAll = async () => {
    const pending = results.slice(0, 15).filter((r) => !translations[r.key]);
    const allAlreadyTranslated = pending.length === 0 && results.length > 0;
    const anyShowingPt = results.some((r) => showPtByKey[r.key]);

    if (allAlreadyTranslated) {
      const nextState: Record<string, boolean> = {};
      for (const r of results) nextState[r.key] = !anyShowingPt;
      setShowPtByKey(nextState);
      return;
    }

    setTranslatingAll(true);
    setError(null);
    try {
      const newMap = await translateItems(pending);
      setTranslations((prev) => ({ ...prev, ...newMap }));
      setShowPtByKey((prev) => {
        const next = { ...prev };
        for (const r of pending) {
          if (newMap[r.key]) next[r.key] = true;
        }
        return next;
      });
      setNotice('Títulos e resumos traduzidos para Português Brasileiro (PT-BR).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao traduzir resultados.');
    } finally {
      setTranslatingAll(false);
    }
  };

  const handleToggleItemTranslation = async (item: ScientificSearchResult) => {
    if (translations[item.key]) {
      setShowPtByKey((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
      return;
    }

    setTranslatingKey(item.key);
    setError(null);
    try {
      const newMap = await translateItems([item]);
      if (newMap[item.key]) {
        setTranslations((prev) => ({ ...prev, ...newMap }));
        setShowPtByKey((prev) => ({ ...prev, [item.key]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao traduzir artigo.');
    } finally {
      setTranslatingKey(null);
    }
  };

  const handleSuggestFolderForItem = async (item: ScientificSearchResult) => {
    if (folderSuggestions[item.key]) {
      setFolderSuggestions((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
      return;
    }
    setSuggestingKey(item.key);
    try {
      const res = await fetch('/api/folders/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          abstract: item.abstract,
          concepts: item.concepts,
          journal: item.journal,
          studyType: item.studyType,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as FolderSuggestionResult;
      setFolderSuggestions((prev) => ({ ...prev, [item.key]: data }));
    } finally {
      setSuggestingKey(null);
    }
  };

  const handleImport = async (item: ScientificSearchResult, folderOverride?: string) => {
    setImportingKey(item.key);
    setNotice(null);
    try {
      const res = await fetch('/api/articles/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          result: item,
          folderId: (folderOverride ?? targetFolderId) || null,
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

  const allTranslated =
    results.length > 0 && results.slice(0, 15).every((r) => Boolean(translations[r.key]));
  const showingAnyPt = results.some((r) => showPtByKey[r.key]);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-obsidian-950">
      {/* Search Header */}
      <div className="shrink-0 p-4 border-b border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Buscador Científico Inteligente
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              PubMed/PMC + OpenAlex + Semantic Scholar + PDF aberto via Unpaywall
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowHistory((v) => !v);
                setShowGuide(false);
              }}
              className={cn(
                'flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border transition-colors',
                showHistory
                  ? 'border-brown-500/45 bg-brown-500/15 text-brown-700 dark:text-brown-200 font-medium'
                  : 'border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-300 hover:border-brown-500/40'
              )}
            >
              <History className="w-3.5 h-3.5 text-brown-400" />
              <span>Histórico</span>
              {searchHistory.length > 0 && (
                <span className="px-1 rounded-full text-[9px] font-mono bg-brown-500/20 text-brown-700 dark:text-brown-200">
                  {searchHistory.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowGuide((v) => !v);
                setShowHistory(false);
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-300 hover:border-brown-500/40"
            >
              <HelpCircle className="w-3.5 h-3.5 text-brown-400" />
              <span>Dicas de busca</span>
              {showGuide ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {/* Expandable Search History */}
        {showHistory && (
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-850 border border-brown-500/30 space-y-2 max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-brown-700 dark:text-brown-200">
                Buscas recentes salvas na nuvem ({searchHistory.length})
              </span>
              {searchHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="flex items-center gap-1 text-[10px] text-zinc-500 hover:text-red-500"
                >
                  <Trash2 className="w-3 h-3" />
                  Limpar histórico
                </button>
              )}
            </div>

            {searchHistory.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                Nenhuma busca salva ainda. Toda pesquisa que você fizer ficará registrada aqui com os filtros usados.
              </p>
            ) : (
              <div className="space-y-1.5">
                {searchHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 hover:border-brown-500/45 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        runSearch(h.query, {
                          evidenceFilter: h.evidenceFilter,
                          highImpactOnly: h.highImpactOnly,
                          openAccessOnly: h.openAccessOnly,
                          yearFrom: h.yearFrom ? String(h.yearFrom) : '',
                        })
                      }
                      className="flex-1 min-w-0 text-left space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {h.query}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                          {h.resultCount} res.
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-[9px] text-zinc-500">
                        {h.evidenceFilter !== 'all' && (
                          <span className="px-1.5 py-0 rounded bg-brown-500/15 text-brown-700 dark:text-brown-300">
                            {h.evidenceFilter === 'synthesis'
                              ? 'Revisões/Meta'
                              : h.evidenceFilter === 'rct'
                                ? 'ECRs'
                                : 'Consensos'}
                          </span>
                        )}
                        {h.highImpactOnly && (
                          <span className="px-1.5 py-0 rounded bg-alchemy-500/15 text-amber-700 dark:text-amber-300">
                            Alto Impacto
                          </span>
                        )}
                        {h.openAccessOnly && (
                          <span className="px-1.5 py-0 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                            Acesso Aberto
                          </span>
                        )}
                        {h.yearFrom && (
                          <span className="px-1.5 py-0 rounded bg-zinc-200/70 dark:bg-obsidian-800">
                            ≥ {h.yearFrom}
                          </span>
                        )}
                        <span className="font-mono ml-auto">
                          {new Date(h.searchedAt).toLocaleString('pt-BR')}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistoryItem(h.id)}
                      title="Remover esta busca"
                      className="p-1 rounded text-zinc-400 hover:text-red-500 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Expandable Search Formula Guide */}
        {showGuide && (
          <div className="p-3 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-brown-500/30 text-[11px] space-y-1.5 text-zinc-700 dark:text-zinc-300">
            <p className="font-semibold text-brown-700 dark:text-brown-300">
              Fórmula prática para achar artigos de alto nível:
            </p>
            <p className="font-mono text-[10px] bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 rounded px-2 py-1">
              [Tema em inglês] + [Desfecho ou população] + [Tipo de estudo / entidade]
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              <li>
                Prefira termos em <strong>inglês</strong> (as APIs internacionais retornam 5x–10x mais revisões) — depois use <strong>Traduzir (PT-BR)</strong> nos resultados.
              </li>
              <li>
                Para consensos, inclua a sigla da sociedade: <code>ISSN</code>, <code>ACSM</code>, <code>WHO</code>, <code>AHA</code>, <code>EASO</code> ou <code>ABESO</code>.
              </li>
              <li>
                Combine os filtros abaixo: comece com <strong>Revisões Sist. &amp; Meta-análises</strong> + <strong>Ano ≥ 2020</strong> para mapear o consenso atual antes de ler ECRs isolados.
              </li>
            </ul>
          </div>
        )}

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

        {(sourcesStatus || results.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-500 font-mono">
              {sourcesStatus &&
                Object.entries(sourcesStatus).map(([src, st]) => (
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

            {results.length > 0 && (
              <button
                type="button"
                disabled={translatingAll}
                onClick={handleTranslateAll}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border border-brown-500/40 bg-brown-500/10 text-brown-700 dark:text-brown-200 hover:bg-brown-500/20 disabled:opacity-50"
              >
                {translatingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
                {translatingAll
                  ? 'Traduzindo para PT-BR...'
                  : allTranslated
                    ? showingAnyPt
                      ? 'Mostrar original (EN)'
                      : 'Mostrar tradução (PT-BR)'
                    : 'Traduzir resultados (PT-BR)'}
              </button>
            )}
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
          <div className="py-6 space-y-5 max-w-3xl mx-auto">
            <div className="text-center space-y-1">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                Buscas prontas por área de interesse (clique para buscar agora)
              </p>
              <p className="text-[11px] text-zinc-500">
                Depois que os resultados aparecerem, clique em <strong>Traduzir resultados (PT-BR)</strong> para ler títulos e resumos em português brasileiro.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {SUGGESTION_GROUPS.map((group) => (
                <div
                  key={group.label}
                  className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 space-y-2"
                >
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brown-700 dark:text-brown-300">
                    {group.label}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => runSearch(s)}
                        className="px-2.5 py-1 rounded-full text-[11px] bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 hover:border-brown-500/50 text-zinc-700 dark:text-zinc-300 transition-colors"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          results.map((item) => {
            const expanded = expandedKey === item.key;
            const tr = translations[item.key];
            const showPt = Boolean(tr && showPtByKey[item.key]);
            const displayTitle = showPt ? tr.titlePt : item.title;
            const displayAbstract = showPt ? tr.abstractPt ?? item.abstract : item.abstract;

            return (
              <article
                key={item.key}
                className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                      {displayTitle}
                    </h3>
                    {showPt && tr.titlePt !== item.title && (
                      <p className="text-[10px] text-zinc-400 italic line-clamp-1">
                        Original: {item.title}
                      </p>
                    )}
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {formatAuthorsShort(item.authors)}
                      {item.year ? ` · ${item.year}` : ''}
                      {item.journal ? ` · ${item.journal}` : ''}
                      {item.citationCount !== null ? ` · ${item.citationCount} citações` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={translatingKey === item.key}
                      onClick={() => handleToggleItemTranslation(item)}
                      title={showPt ? 'Ver texto original' : 'Traduzir título e resumo para PT-BR'}
                      className={cn(
                        'flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors',
                        showPt
                          ? 'border-brown-500/40 bg-brown-500/15 text-brown-700 dark:text-brown-200'
                          : 'border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-300 hover:border-brown-500/40'
                      )}
                    >
                      {translatingKey === item.key ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Languages className="w-3.5 h-3.5" />
                      )}
                      <span>{showPt ? 'EN' : 'PT-BR'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={importingKey === item.key}
                      onClick={() => handleImport(item)}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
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
                {displayAbstract && (
                  <div className="text-xs text-zinc-600 dark:text-zinc-300 font-serif leading-relaxed">
                    <p className={expanded ? '' : 'line-clamp-3'}>{displayAbstract}</p>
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
                  <button
                    type="button"
                    disabled={suggestingKey === item.key}
                    onClick={() => handleSuggestFolderForItem(item)}
                    className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-full border border-brown-500/35 bg-brown-500/10 text-brown-700 dark:text-brown-300 hover:bg-brown-500/20 font-medium"
                  >
                    {suggestingKey === item.key ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    Sugerir pasta
                  </button>
                </div>

                {folderSuggestions[item.key] && (() => {
                  const fsug = folderSuggestions[item.key];
                  return (
                    <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-brown-500/30 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-brown-700 dark:text-brown-200 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-brown-400" />
                          Pastas compatíveis
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFolderSuggestions((prev) => {
                              const next = { ...prev };
                              delete next[item.key];
                              return next;
                            })
                          }
                          className="text-zinc-400 hover:text-zinc-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>

                      {fsug.matchedFolders.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {fsug.matchedFolders.map((m) => (
                            <button
                              key={m.folderId}
                              type="button"
                              onClick={() => handleImport(item, m.folderId)}
                              title={m.reason}
                              className="px-2 py-1 rounded-md border border-brown-500/35 bg-white dark:bg-obsidian-900 hover:bg-brown-500/15 text-[10px] font-medium"
                            >
                              Importar em: <strong>{m.folderName}</strong>
                            </button>
                          ))}
                        </div>
                      )}

                      {fsug.newFolderSuggestion && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-white dark:bg-obsidian-900 border border-dashed border-brown-500/40">
                          <div className="min-w-0">
                            <p className="text-[10px] font-medium text-brown-700 dark:text-brown-300">
                              Sugestão de nova pasta: <strong>{fsug.newFolderSuggestion.name}</strong> ({fsug.newFolderSuggestion.areaGroup})
                            </p>
                            <p className="text-[10px] text-zinc-500">
                              {fsug.newFolderSuggestion.reason}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={creatingFolderKey === item.key}
                            onClick={async () => {
                              setCreatingFolderKey(item.key);
                              try {
                                const created = await onCreateFolder(
                                  fsug.newFolderSuggestion!.name,
                                  fsug.newFolderSuggestion!.areaGroup
                                );
                                if (created) {
                                  setTargetFolderId(created.id);
                                  await handleImport(item, created.id);
                                }
                              } finally {
                                setCreatingFolderKey(null);
                              }
                            }}
                            className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
                          >
                            {creatingFolderKey === item.key ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <FolderPlus className="w-3 h-3" />
                            )}
                            Criar e importar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
