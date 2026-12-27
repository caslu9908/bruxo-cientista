'use client';

import { RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GraphNode, GraphPayload } from '@/types';

interface SmartConnectionsViewProps {
  onSelectArticleId: (articleId: string) => void;
  onExploreConnection: (prompt: string) => void;
}

export function SmartConnectionsView({
  onSelectArticleId,
  onExploreConnection,
}: SmartConnectionsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [graphData, setGraphData] = useState<GraphPayload | null>(null);
  const [minSimilarity, setMinSimilarity] = useState(0.28);
  const [loading, setLoading] = useState(true);
  const [visibleTypes, setVisibleTypes] = useState<Record<GraphNode['type'], boolean>>({
    article: true,
    author: true,
    concept: true,
    theme: true,
  });

  const loadGraph = async (sim = minSimilarity) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/graph?minSimilarity=${sim}`);
      if (res.ok) {
        const data = (await res.json()) as GraphPayload;
        setGraphData(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph(minSimilarity);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minSimilarity]);

  useEffect(() => {
    if (!graphData || !containerRef.current) return;
    const el = containerRef.current;
    el.innerHTML = '';

    const nodes = graphData.nodes.filter((n) => visibleTypes[n.type]);
    const allowedIds = new Set(nodes.map((n) => n.id));
    const links = graphData.links
      .filter((l) => allowedIds.has(String(l.source)) && allowedIds.has(String(l.target)))
      .map((l) => ({ ...l }));

    if (nodes.length === 0) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let fg: any = null;
    let cancelled = false;

    (async () => {
      const mod = await import('force-graph');
      if (cancelled || !containerRef.current) return;
      const ForceGraphFactory = mod.default;

      fg = new ForceGraphFactory(el)
        .width(el.clientWidth || 700)
        .height(el.clientHeight || 420)
        .backgroundColor('rgba(0,0,0,0)')
        .graphData({ nodes, links })
        .nodeLabel((node: object) => {
          const n = node as GraphNode;
          return `${n.label} (${n.type})`;
        })
        .nodeColor((node: object) => (node as GraphNode).color)
        .nodeVal((node: object) => (node as GraphNode).val)
        .nodeCanvasObject((node: object, ctx: CanvasRenderingContext2D, globalScale: number) => {
          const n = node as GraphNode & { x: number; y: number };
          const radius = Math.sqrt(n.val || 5) * 2.2;
          ctx.beginPath();
          ctx.arc(n.x, n.y, radius, 0, 2 * Math.PI, false);
          ctx.fillStyle = n.color;
          ctx.fill();

          if (globalScale >= 0.8 || n.type === 'article' || n.type === 'theme') {
            const fontSize = Math.max(3.5, 11 / globalScale);
            ctx.font = `${n.type === 'article' ? '600 ' : ''}${fontSize}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = document.documentElement.classList.contains('dark')
              ? 'rgba(244,244,245,0.9)'
              : 'rgba(24,24,27,0.9)';
            ctx.fillText(n.label.slice(0, 32), n.x, n.y + radius + 2);
          }
        })
        .linkColor((link: object) => {
          const l = link as { type: string; interdisciplinary?: boolean };
          if (l.type === 'semantic_link') {
            return l.interdisciplinary
              ? 'rgba(251, 191, 36, 0.78)'
              : 'rgba(167, 139, 250, 0.65)';
          }
          return 'rgba(148, 163, 184, 0.25)';
        })
        .linkWidth((link: object) => {
          const l = link as { type: string; weight: number };
          return l.type === 'semantic_link' ? Math.max(1.5, l.weight * 3) : 0.8;
        })
        .linkLineDash((link: object) => {
          const l = link as { type: string };
          return l.type === 'semantic_link' ? [5, 4] : null;
        })
        .onNodeClick((node: object) => {
          const n = node as GraphNode;
          if (n.type === 'article' && n.articleId) {
            onSelectArticleId(n.articleId);
          }
        });

      const ro = new ResizeObserver(() => {
        if (fg && el) {
          fg.width(el.clientWidth || 700).height(el.clientHeight || 420);
        }
      });
      ro.observe(el);

      setTimeout(() => {
        if (fg) fg.zoomToFit(400, 40);
      }, 600);
    })();

    return () => {
      cancelled = true;
      if (fg?._destructor) fg._destructor();
    };
  }, [graphData, visibleTypes, onSelectArticleId]);

  const legendItems: Array<{ type: GraphNode['type']; label: string; color: string }> = [
    { type: 'article', label: 'Artigos', color: '#D4A574' },
    { type: 'author', label: 'Autores', color: '#A46331' },
    { type: 'concept', label: 'Conceitos', color: '#E8CBA8' },
    { type: 'theme', label: 'Temas', color: '#874D22' },
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-obsidian-950">
      {/* Controls */}
      <div className="shrink-0 p-3 border-b border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {legendItems.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() =>
                setVisibleTypes((prev) => ({ ...prev, [item.type]: !prev[item.type] }))
              }
              className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] border transition-opacity ${
                visibleTypes[item.type]
                  ? 'border-zinc-200 dark:border-obsidian-700 opacity-100'
                  : 'border-dashed border-zinc-300 dark:border-obsidian-700 opacity-45'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px]">
          <label className="flex items-center gap-1.5 text-zinc-500">
            <span>Similaridade mín.:</span>
            <input
              type="range"
              min={0.1}
              max={0.8}
              step={0.05}
              value={minSimilarity}
              onChange={(e) => setMinSimilarity(Number(e.target.value))}
              className="w-20 accent-brown-500"
            />
            <span className="font-mono w-7">{Math.round(minSimilarity * 100)}%</span>
          </label>
          <button
            type="button"
            onClick={() => loadGraph(minSimilarity)}
            className="flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-obsidian-700 hover:bg-zinc-100 dark:hover:bg-obsidian-800"
          >
            <RefreshCw className="w-3 h-3" /> Atualizar
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div className="relative flex-1 overflow-hidden">
        {loading ? (
          <div className="h-full flex items-center justify-center text-xs text-zinc-500">
            Construindo grafo Smart Connections...
          </div>
        ) : !graphData || graphData.stats.articles === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2">
            <p className="text-3xl">🕸️</p>
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              Seu grafo ainda está vazio
            </h3>
            <p className="text-xs text-zinc-500 max-w-md">
              Importe artigos pelo <strong>Buscador Científico</strong> ou faça upload de PDFs. Conforme você gera Fichas Críticas e adiciona tags, o grafo revela automaticamente conexões ocultas entre temas (ex: Dopamina em Redes Sociais ↔ Análise do Comportamento ↔ Obesidade).
            </p>
          </div>
        ) : (
          <div ref={containerRef} className="w-full h-full" />
        )}
      </div>

      {/* Hidden Connections Drawer */}
      {graphData && graphData.hiddenConnections.length > 0 && (
        <div className="shrink-0 max-h-48 overflow-y-auto p-3 border-t border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Conexões Ocultas & Interdisciplinares ({graphData.hiddenConnections.length})
            </h4>
            <span className="text-[10px] text-zinc-500 font-mono">
              {graphData.stats.articles} artigos · {graphData.stats.concepts} conceitos · {graphData.stats.semanticLinks} elos semânticos
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {graphData.hiddenConnections.slice(0, 6).map((c, idx) => (
              <div
                key={idx}
                className="p-2 rounded-lg border border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-850 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span
                    className={
                      c.interdisciplinary
                        ? 'px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium'
                        : 'px-1.5 py-0.5 rounded bg-brown-500/15 text-brown-700 dark:text-brown-300'
                    }
                  >
                    {c.interdisciplinary ? 'Interdisciplinar' : 'Mesmo tema'} · {Math.round(c.similarity * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onExploreConnection(
                        `Explique a possível conexão conceitual e interdisciplinar entre os estudos "${c.sourceTitle}" (${c.sourceTheme}) e "${c.targetTitle}" (${c.targetTheme}). Seja rigoroso: o que é ponte teórica plausível e o que seria extrapolação?`
                      )
                    }
                    className="text-brown-600 dark:text-brown-400 hover:underline font-medium"
                  >
                    Explorar com Bruxo →
                  </button>
                </div>
                <p className="text-[11px] text-zinc-800 dark:text-zinc-200 line-clamp-1">
                  {c.sourceTitle} <span className="text-zinc-400">↔</span> {c.targetTitle}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
