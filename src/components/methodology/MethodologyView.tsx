'use client';

import { FileText, Loader2, RefreshCw, ScrollText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { MethodologyDoc } from '@/types';

interface MethodologyViewProps {
  directory: string;
  docs: MethodologyDoc[];
  onUpdated: (docs: MethodologyDoc[]) => void;
}

export function MethodologyView({
  directory,
  docs,
  onUpdated,
}: MethodologyViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleReindex = async (force = false) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/methodology/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      });
      const data = (await res.json()) as {
        docs?: MethodologyDoc[];
        stats?: { indexed: number; skipped: number; removed: number; totalChunks: number };
      };
      if (data.docs) onUpdated(data.docs);
      if (data.stats) {
        setStatusMsg(
          `Reindexado: ${data.stats.indexed} atualizado(s), ${data.stats.skipped} inalterado(s), ${data.stats.removed} removido(s). Total: ${data.stats.totalChunks} trechos no RAG.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      for (const f of arr) fd.append('files', f);
      const res = await fetch('/api/methodology', { method: 'POST', body: fd });
      const data = (await res.json()) as {
        docs?: MethodologyDoc[];
        saved?: string[];
      };
      if (data.docs) onUpdated(data.docs);
      if (data.saved?.length) {
        setStatusMsg(`Enviado e indexado com sucesso: ${data.saved.join(', ')}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-50 dark:bg-obsidian-950 space-y-4">
      <div className="p-4 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
            <ScrollText className="w-4 h-4 text-brown-400" />
            Constituição Metodológica do Bruxo Cientista
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xl leading-relaxed">
            Todos os PDFs, apostilas e notas <code className="font-mono">.md</code> / <code className="font-mono">.txt</code> enviados aqui ficam salvos com segurança no <strong>Supabase Storage</strong> e indexados no <strong>Postgres RAG híbrido</strong> (Full-Text Português + embeddings), acessíveis de qualquer dispositivo.
          </p>
          <p className="text-[10px] font-mono text-zinc-500 bg-zinc-100 dark:bg-obsidian-850 px-2 py-1 rounded inline-block">
            {directory || '/knowledge_base/metodologia/'}
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => handleReindex(false)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Reindexar Pasta
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-brown-500/10 border border-brown-500/30 text-xs text-brown-700 dark:text-brown-300">
          {statusMsg}
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragActive(false);
          await handleUploadFiles(e.dataTransfer.files);
        }}
        className={`p-6 rounded-xl border-2 border-dashed text-center space-y-2 transition-colors ${
          dragActive
            ? 'border-brown-500 bg-brown-500/10'
            : 'border-zinc-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900'
        }`}
      >
        <Upload className="w-6 h-6 mx-auto text-brown-400" />
        <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
          Arraste aqui seus PDFs, apostilas ou anotações de cursos (.pdf, .md, .txt)
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.md,.txt"
          className="hidden"
          onChange={async (e) => {
            if (e.target.files) await handleUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="px-3 py-1.5 rounded-md text-xs font-medium border border-brown-500/40 text-brown-700 dark:text-brown-300 hover:bg-brown-500/10"
        >
          Selecionar arquivos
        </button>
      </div>

      {/* Indexed Docs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 px-1">
          Documentos Indexados ({docs.length})
        </h3>
        {docs.length === 0 ? (
          <p className="text-xs text-zinc-500 px-1">
            Nenhum documento indexado ainda. Clique em <strong>Reindexar Pasta</strong> para carregar o guia base.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {docs.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-lg bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-brown-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {d.filename}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {d.chunkCount} trechos · {(d.charCount / 1000).toFixed(1)}k caracteres · indexado em{' '}
                      {new Date(d.indexedAt).toLocaleString('pt-BR')}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
