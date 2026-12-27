'use client';

import {
  ChevronLeft,
  ChevronRight,
  Highlighter,
  MessageSquarePlus,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Highlight } from '@/types';

interface PdfReaderProps {
  articleId: string;
  highlights: Highlight[];
  onHighlightsChange: (highlights: Highlight[]) => void;
  onSendToChat: (quote: string, presetQuestion?: string) => void;
}

const COLOR_STYLES: Record<Highlight['color'], string> = {
  yellow: 'bg-amber-400/25 border-amber-400/60',
  green: 'bg-brown-400/25 border-brown-400/60',
  blue: 'bg-sky-400/25 border-sky-400/60',
  pink: 'bg-pink-400/25 border-pink-400/60',
};

export function PdfReader({
  articleId,
  highlights,
  onHighlightsChange,
  onSendToChat,
}: PdfReaderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showHighlightsDrawer, setShowHighlightsDrawer] = useState(true);

  const [selectionText, setSelectionText] = useState('');
  const [highlightColor, setHighlightColor] = useState<Highlight['color']>('yellow');
  const [highlightNote, setHighlightNote] = useState('');
  const [savingHighlight, setSavingHighlight] = useState(false);

  // Load PDF document locally from API route
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPageNumber(1);
    setSelectionText('');

    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const loadingTask = pdfjs.getDocument({
          url: `/api/articles/${articleId}/pdf`,
          withCredentials: false,
        });
        const doc = await loadingTask.promise;
        if (!cancelled) {
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? `Erro ao carregar PDF: ${err.message}`
              : 'Não foi possível renderizar este PDF.'
          );
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [articleId]);

  // Render current page canvas + selectable text layer
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !textLayerRef.current) return;
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (cancelled) return;

        // Text layer for selection
        const textLayerEl = textLayerRef.current!;
        textLayerEl.innerHTML = '';
        textLayerEl.style.width = `${viewport.width}px`;
        textLayerEl.style.height = `${viewport.height}px`;
        textLayerEl.style.setProperty('--scale-factor', String(scale));

        const textContent = await page.getTextContent();
        const pdfjs = await import('pdfjs-dist');
        if (typeof pdfjs.TextLayer === 'function') {
          const tl = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textLayerEl,
            viewport,
          });
          await tl.render();
        }
      } catch {
        // Ignore cancelled render tasks
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask?.cancel) renderTask.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  const handleMouseUp = useCallback(() => {
    const sel = window.getSelection();
    const text = sel?.toString().replace(/\s+/g, ' ').trim() || '';
    if (text.length >= 4) {
      setSelectionText(text.slice(0, 1200));
    }
  }, []);

  const handleSaveHighlight = async () => {
    if (!selectionText.trim()) return;
    setSavingHighlight(true);
    try {
      const res = await fetch(`/api/articles/${articleId}/highlights`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageNumber,
          quote: selectionText.trim(),
          note: highlightNote.trim() || null,
          color: highlightColor,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { highlights: Highlight[] };
        onHighlightsChange(data.highlights);
        setSelectionText('');
        setHighlightNote('');
        window.getSelection()?.removeAllRanges();
      }
    } finally {
      setSavingHighlight(false);
    }
  };

  const handleDeleteHighlight = async (highlightId: string) => {
    const res = await fetch(`/api/articles/${articleId}/highlights/${highlightId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = (await res.json()) as { highlights: Highlight[] };
      onHighlightsChange(data.highlights);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-100 dark:bg-obsidian-950">
      {/* Toolbar */}
      <div className="shrink-0 h-10 px-3 flex items-center justify-between border-b border-zinc-200 dark:border-obsidian-700/70 bg-white dark:bg-obsidian-900">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-obsidian-800 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300">
            {numPages > 0 ? `${pageNumber} / ${numPages}` : '—'}
          </span>
          <button
            type="button"
            disabled={pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-obsidian-800 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-obsidian-800"
            title="Diminuir zoom"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono w-11 text-center text-zinc-600 dark:text-zinc-400">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-obsidian-800"
            title="Aumentar zoom"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-zinc-200 dark:bg-obsidian-700 mx-1" />

          <button
            type="button"
            onClick={() => setShowHighlightsDrawer((v) => !v)}
            className={cn(
              'flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors',
              showHighlightsDrawer
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-obsidian-800'
            )}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>Grifos ({highlights.length})</span>
          </button>
        </div>
      </div>

      {/* Action bar when text is selected */}
      {selectionText && (
        <div className="shrink-0 p-2.5 bg-brown-50 dark:bg-obsidian-850 border-b border-brown-500/30 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] text-zinc-700 dark:text-zinc-200 italic line-clamp-2">
              “{selectionText}”
            </p>
            <button
              type="button"
              onClick={() => setSelectionText('')}
              className="text-[11px] text-zinc-400 hover:text-zinc-600 shrink-0"
            >
              Fechar
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 mr-1">
              {(['yellow', 'green', 'blue', 'pink'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setHighlightColor(c)}
                  className={cn(
                    'w-4 h-4 rounded-full border-2',
                    c === 'yellow' && 'bg-amber-400',
                    c === 'green' && 'bg-brown-400',
                    c === 'blue' && 'bg-sky-400',
                    c === 'pink' && 'bg-pink-400',
                    highlightColor === c ? 'border-zinc-900 dark:border-white scale-110' : 'border-transparent'
                  )}
                />
              ))}
            </div>
            <input
              type="text"
              value={highlightNote}
              onChange={(e) => setHighlightNote(e.target.value)}
              placeholder="Nota opcional..."
              className="flex-1 min-w-[120px] px-2 py-1 text-[11px] rounded bg-white dark:bg-obsidian-900 border border-zinc-300 dark:border-obsidian-700"
            />
            <button
              type="button"
              disabled={savingHighlight}
              onClick={handleSaveHighlight}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              <Highlighter className="w-3 h-3" />
              Grifar
            </button>
            <button
              type="button"
              onClick={() =>
                onSendToChat(
                  selectionText,
                  'Me explique essa estatística / trecho de forma didática e rigorosa.'
                )
              }
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-brown-600 hover:bg-brown-500 text-white"
            >
              <Sparkles className="w-3 h-3" />
              Explicar estatística
            </button>
            <button
              type="button"
              onClick={() =>
                onSendToChat(
                  selectionText,
                  'Como transformo isso em um argumento didático para redes sociais sem sensacionalismo?'
                )
              }
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-brown-600 hover:bg-brown-500 text-white"
            >
              <MessageSquarePlus className="w-3 h-3" />
              Argumento didático
            </button>
          </div>
        </div>
      )}

      {/* Main Content: PDF canvas + optional Highlights sidebar */}
      <div className="flex-1 flex overflow-hidden">
        <div
          ref={containerRef}
          onMouseUp={handleMouseUp}
          className="flex-1 overflow-auto p-4 flex justify-center items-start"
        >
          {loading ? (
            <div className="py-16 text-xs text-zinc-500">Carregando PDF local...</div>
          ) : error ? (
            <div className="py-16 text-xs text-red-500 max-w-md text-center">{error}</div>
          ) : (
            <div className="relative shadow-xl rounded bg-white">
              <canvas ref={canvasRef} className="block rounded" />
              <div ref={textLayerRef} className="bruxo-pdf-text-layer" />
            </div>
          )}
        </div>

        {showHighlightsDrawer && (
          <div className="w-64 shrink-0 border-l border-zinc-200 dark:border-obsidian-700/70 bg-white dark:bg-obsidian-900 flex flex-col overflow-hidden">
            <div className="p-2.5 border-b border-zinc-200 dark:border-obsidian-700/70 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                Trechos Grifados
              </span>
              <span className="text-[10px] text-zinc-400">salvos em .md</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {highlights.length === 0 ? (
                <p className="text-[11px] text-zinc-400 p-2 leading-relaxed">
                  Selecione qualquer trecho no PDF ao lado para grifar, anotar ou perguntar direto ao Bruxo Cientista.
                </p>
              ) : (
                highlights.map((h) => (
                  <div
                    key={h.id}
                    className={cn(
                      'p-2 rounded-md border text-[11px] space-y-1.5',
                      COLOR_STYLES[h.color] || COLOR_STYLES.yellow
                    )}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                      <button
                        type="button"
                        onClick={() => setPageNumber(h.pageNumber)}
                        className="hover:underline"
                      >
                        Página {h.pageNumber}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSendToChat(h.quote)}
                          title="Enviar ao chat do Bruxo"
                          className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <MessageSquarePlus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHighlight(h.id)}
                          title="Remover grifo"
                          className="p-0.5 rounded hover:bg-red-500/20 text-red-600 dark:text-red-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <p className="text-zinc-800 dark:text-zinc-100 leading-snug italic">
                      “{h.quote}”
                    </p>
                    {h.note && (
                      <p className="text-[10px] text-zinc-700 dark:text-zinc-300 bg-white/60 dark:bg-black/20 rounded px-1.5 py-1">
                        {h.note}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
