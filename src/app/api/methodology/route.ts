import crypto from 'node:crypto';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { listMethodologyDocs } from '@/lib/db/queries';
import { indexMethodologyDocument } from '@/lib/rag/indexer';
import { extractTextFromPdfBuffer } from '@/lib/rag/pdf-extract';
import { requireAuth } from '@/lib/supabase/server';
import { sanitizeStorageKey } from '@/lib/utils';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET() {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const docs = await listMethodologyDocs(auth.supabase, auth.user.id);
    return NextResponse.json({
      directory: 'Supabase Storage (methodology-files) + Postgres RAG',
      docs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar base metodológica' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const contentType = request.headers.get('content-type') || '';

    // Fluxo recomendado (sem limite de 4,5 MB da Vercel): navegador envia direto ao Supabase Storage
    // e chama este endpoint apenas com { storagePath, filename } para extrair texto e indexar no RAG.
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as {
        storagePath?: string;
        filename?: string;
      };
      const storagePath = body.storagePath?.trim() || '';
      const displayName = path.basename(body.filename?.trim() || storagePath);

      if (!storagePath || !storagePath.startsWith(`${user.id}/`)) {
        return NextResponse.json(
          { error: 'Caminho de arquivo inválido.' },
          { status: 400 }
        );
      }

      const ext = path.extname(displayName).toLowerCase();
      if (!['.pdf', '.md', '.txt'].includes(ext)) {
        return NextResponse.json(
          { error: 'Formato não suportado. Use .pdf, .md ou .txt.' },
          { status: 400 }
        );
      }

      const { data: blob, error: dlErr } = await supabase.storage
        .from('methodology-files')
        .download(storagePath);

      if (dlErr || !blob) {
        throw new Error(`Não foi possível baixar do Storage: ${dlErr?.message || 'arquivo ausente'}`);
      }

      const buffer = Buffer.from(await blob.arrayBuffer());
      const content =
        ext === '.pdf'
          ? (await extractTextFromPdfBuffer(buffer)).fullText
          : buffer.toString('utf-8');

      if (!content.trim()) {
        return NextResponse.json(
          {
            error: `Não foi possível extrair texto legível de "${displayName}" (pode ser um PDF escaneado como imagem sem OCR).`,
          },
          { status: 422 }
        );
      }

      const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
      const res = await indexMethodologyDocument({
        supabase,
        userId: user.id,
        filename: displayName,
        content,
        storagePath,
        fileHash,
      });

      const docs = await listMethodologyDocs(supabase, user.id);
      return NextResponse.json({
        saved: [displayName],
        doc: docs.find((d) => d.id === res.docId) ?? null,
        chunkCount: res.chunkCount,
        stats: { indexed: 1, skipped: 0, removed: 0, totalChunks: res.chunkCount },
        docs,
      });
    }

    // Fluxo legado multipart/form-data (arquivos pequenos)
    const form = await request.formData();
    const files = form.getAll('files') as File[];
    const single = form.get('file') as File | null;
    const allFiles = files.length > 0 ? files : single ? [single] : [];

    if (allFiles.length === 0) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 });
    }

    const saved: string[] = [];
    let totalChunks = 0;

    for (const file of allFiles) {
      const ext = path.extname(file.name).toLowerCase();
      if (!['.pdf', '.md', '.txt'].includes(ext)) continue;
      const displayName = path.basename(file.name);
      const safeKey = sanitizeStorageKey(displayName);
      const buffer = Buffer.from(await file.arrayBuffer());
      const storagePath = `${user.id}/${safeKey}`;

      const { error: uploadErr } = await supabase.storage
        .from('methodology-files')
        .upload(storagePath, buffer, {
          contentType: ext === '.pdf' ? 'application/pdf' : 'text/plain; charset=utf-8',
          upsert: true,
        });
      if (uploadErr) {
        throw new Error(`Erro no upload de ${displayName}: ${uploadErr.message}`);
      }

      const content =
        ext === '.pdf'
          ? (await extractTextFromPdfBuffer(buffer)).fullText
          : buffer.toString('utf-8');

      const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
      const res = await indexMethodologyDocument({
        supabase,
        userId: user.id,
        filename: displayName,
        content,
        storagePath,
        fileHash,
      });
      saved.push(displayName);
      totalChunks += res.chunkCount;
    }

    const docs = await listMethodologyDocs(supabase, user.id);
    return NextResponse.json({
      saved,
      stats: { indexed: saved.length, skipped: 0, removed: 0, totalChunks },
      docs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao enviar arquivo metodológico' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const url = new URL(request.url);
    const id = url.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'ID do documento é obrigatório.' }, { status: 400 });
    }

    const { data: doc, error: findErr } = await supabase
      .from('methodology_docs')
      .select('id, storage_path')
      .eq('user_id', user.id)
      .eq('id', id)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!doc) {
      return NextResponse.json({ error: 'Documento não encontrado.' }, { status: 404 });
    }

    if (doc.storage_path) {
      await supabase.storage
        .from('methodology-files')
        .remove([String(doc.storage_path)]);
    }

    const { error: delErr } = await supabase
      .from('methodology_docs')
      .delete()
      .eq('user_id', user.id)
      .eq('id', id);

    if (delErr) throw delErr;

    const docs = await listMethodologyDocs(supabase, user.id);
    return NextResponse.json({ ok: true, docs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao remover documento metodológico' },
      { status: 500 }
    );
  }
}
