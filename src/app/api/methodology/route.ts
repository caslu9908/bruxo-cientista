import crypto from 'node:crypto';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { listMethodologyDocs } from '@/lib/db/queries';
import { indexMethodologyDocument } from '@/lib/rag/indexer';
import { extractTextFromPdfBuffer } from '@/lib/rag/pdf-extract';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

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
      const safeName = path.basename(file.name).replace(/[^\w.\-\s()]/g, '_');
      const buffer = Buffer.from(await file.arrayBuffer());
      const storagePath = `${user.id}/${safeName}`;

      const { error: uploadErr } = await supabase.storage
        .from('methodology-files')
        .upload(storagePath, buffer, {
          contentType: ext === '.pdf' ? 'application/pdf' : 'text/plain; charset=utf-8',
          upsert: true,
        });
      if (uploadErr) {
        throw new Error(`Erro no upload de ${safeName}: ${uploadErr.message}`);
      }

      const content =
        ext === '.pdf'
          ? (await extractTextFromPdfBuffer(buffer)).fullText
          : buffer.toString('utf-8');

      const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
      const res = await indexMethodologyDocument({
        supabase,
        userId: user.id,
        filename: safeName,
        content,
        storagePath,
        fileHash,
      });
      saved.push(safeName);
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
