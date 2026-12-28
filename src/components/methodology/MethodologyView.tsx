'use client';

import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ScrollText,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { sanitizeStorageKey } from '@/lib/utils';
import type { MethodologyDoc } from '@/types';

interface MethodologyViewProps {
  directory: string;
  docs: MethodologyDoc[];
  onUpdated: (docs: MethodologyDoc[]) => void;
}

interface UploadProgress {
  current: number;
  total: number;
  filename: string;
  phase: 'upload' | 'index';
}

export function MethodologyView({
  directory,
  docs,
  onUpdated,
}: MethodologyViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errors, setErrors] = useState<Array<{ filename: string; reason: string }>>([]);

  const handleReindex = async (force = false) => {
    setBusy(true);
    setStatusMsg(null);
    setErrors([]);
    try {
      const res = await fetch('/api/methodology/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      });
      const data = (await res.json()) as {
        docs?: MethodologyDoc[];
        stats?: { indexed: number; skipped: number; removed: number; totalChunks: number };
        error?: string;
      };
      if (!res.ok) {
        setErrors([{ filename: 'Reindexação', reason: data.error || 'Falha ao reindexar.' }]);
        return;
      }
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
    const validFiles = Array.from(fileList).filter((f) => {
      const lower = f.name.toLowerCase();
      return lower.endsWith('.pdf') || lower.endsWith('.md') || lower.endsWith('.txt');
    });

    if (validFiles.length === 0) {
      setErrors([
        {
          filename: 'Seleção',
          reason: 'Selecione arquivos .pdf, .md ou .txt.',
        },
      ]);
      return;
    }

    setBusy(true);
    setStatusMsg(null);
    setErrors([]);

    const supabase = createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      setErrors([
        {
          filename: 'Sessão',
          reason: 'Sua sessão expirou. Recarregue a página e faça login novamente.',
        },
      ]);
      setBusy(false);
      return;
    }

    let okCount = 0;
    const failedList: Array<{ filename: string; reason: string }> = [];

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const safeKey = sanitizeStorageKey(file.name);
      const storagePath = `${user.id}/${safeKey}`;
      const isPdf = file.name.toLowerCase().endsWith('.pdf');

      try {
        // 1. Upload direto do navegador ao Supabase Storage (evita o limite de 4,5 MB da Vercel)
        setProgress({
          current: i + 1,
          total: validFiles.length,
          filename: file.name,
          phase: 'upload',
        });

        const { error: uploadErr } = await supabase.storage
          .from('methodology-files')
          .upload(storagePath, file, {
            contentType: isPdf ? 'application/pdf' : 'text/plain; charset=utf-8',
            upsert: true,
          });

        if (uploadErr) {
          throw new Error(uploadErr.message);
        }

        // 2. Indexa 1 arquivo por vez no Postgres RAG
        setProgress({
          current: i + 1,
          total: validFiles.length,
          filename: file.name,
          phase: 'index',
        });

        const res = await fetch('/api/methodology', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            storagePath,
            filename: file.name,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          docs?: MethodologyDoc[];
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || `Erro HTTP ${res.status} ao indexar`);
        }

        if (data.docs) onUpdated(data.docs);
        okCount++;
      } catch (err) {
        failedList.push({
          filename: file.name,
          reason: err instanceof Error ? err.message : 'Erro desconhecido.',
        });
      }
    }

    setProgress(null);
    setBusy(false);
    setErrors(failedList);
    if (okCount > 0) {
      setStatusMsg(
        `${okCount} de ${validFiles.length} arquivo(s) enviado(s) e indexado(s) com sucesso!`
      );
    }
  };

  const handleDelete = async (doc: MethodologyDoc) => {
    if (!window.confirm(`Remover "${doc.filename}" da base metodológica?`)) return;
    setDeletingId(doc.id);
    setStatusMsg(null);
    setErrors([]);
    try {
      const res = await fetch(`/api/methodology?id=${encodeURIComponent(doc.id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { docs?: MethodologyDoc[]; error?: string };
      if (!res.ok) {
        setErrors([{ filename: doc.filename, reason: data.error || 'Erro ao remover.' }]);
        return;
      }
      if (data.docs) onUpdated(data.docs);
      setStatusMsg(`"${doc.filename}" removido da base metodológica.`);
    } finally {
      setDeletingId(null);
    }
  };

  const progressPct = progress
    ? Math.round(((progress.current - (progress.phase === 'upload' ? 0.6 : 0.2)) / progress.total) * 100)
    : 0;

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-50 dark:bg-obsidian-950 space-y-4">
      <div className="p-4 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
            <ScrollText className="w-4 h-4 text-brown-400" />
            Constituição Metodológica do Bruxo Cientista
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xl leading-relaxed">
            Todos os PDFs, apostilas e notas <code className="font-mono">.md</code> / <code className="font-mono">.txt</code> enviados aqui ficam salvos com segurança no <strong>Supabase Storage</strong> e indexados no <strong>Postgres RAG híbrido</strong> (Full-Text Português + embeddings), acessíveis de qualquer dispositivo. Você pode enviar vários PDFs de uma vez — eles são processados em fila automática, sem limite de 5 arquivos.
          </p>
          <p className="text-[10px] font-mono text-zinc-500 bg-zinc-100 dark:bg-obsidian-850 px-2 py-1 rounded inline-block">
            {directory || 'Supabase Storage (methodology-files) + Postgres RAG'}
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => handleReindex(false)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
        >
          {busy && !progress ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Reindexar Pasta
        </button>
      </div>

      {/* Barra de progresso da fila */}
      {progress && (
        <div className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-brown-500/40 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-brown-700 dark:text-brown-200 truncate">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-brown-400 shrink-0" />
              <span className="truncate">
                ({progress.current}/{progress.total}){' '}
                {progress.phase === 'upload' ? 'Enviando' : 'Indexando no RAG'}:{' '}
                <strong>{progress.filename}</strong>
              </span>
            </span>
            <span className="font-mono text-[11px] text-brown-500 shrink-0">
              {progressPct}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-obsidian-800 overflow-hidden">
            <div
              className="h-full bg-brown-500 transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="p-3 rounded-lg bg-brown-500/10 border border-brown-500/30 text-xs text-brown-700 dark:text-brown-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-brown-400" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errors.length > 0 && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errors.length} arquivo(s) com erro:</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {errors.map((e, idx) => (
              <li key={`${e.filename}-${idx}`}>
                <strong>{e.filename}:</strong> {e.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragActive(false);
          if (!busy) await handleUploadFiles(e.dataTransfer.files);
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
        <p className="text-[11px] text-zinc-400">
          Upload direto ao Supabase Storage em fila (1 por vez) — aceita PDFs grandes e lotes com 10, 20 ou mais arquivos.
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.md,.txt"
          disabled={busy}
          className="hidden"
          onChange={async (e) => {
            if (e.target.files) await handleUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="px-3 py-1.5 rounded-md text-xs font-medium border border-brown-500/40 text-brown-700 dark:text-brown-300 hover:bg-brown-500/10 disabled:opacity-50"
        >
          {busy ? 'Processando fila...' : 'Selecionar arquivos'}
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
                <button
                  type="button"
                  disabled={deletingId === d.id || busy}
                  onClick={() => handleDelete(d)}
                  title="Remover documento"
                  className="p-1.5 rounded text-zinc-400 hover:text-red-500 hover:bg-red-500/10 disabled:opacity-40 shrink-0"
                >
                  {deletingId === d.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
