import { NextResponse } from 'next/server';
import { getArticleById } from '@/lib/db/queries';
import { embedText } from '@/lib/rag/embeddings';
import { extractTextFromPdfBuffer } from '@/lib/rag/pdf-extract';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { id } = await context.params;
    const article = await getArticleById(auth.supabase, auth.user.id, id);
    if (!article || !article.pdfPath) {
      return NextResponse.json({ error: 'PDF não encontrado.' }, { status: 404 });
    }

    const { data: blob, error } = await auth.supabase.storage
      .from('article-pdfs')
      .download(article.pdfPath);

    if (error || !blob) {
      return NextResponse.json({ error: 'PDF ausente no Storage.' }, { status: 404 });
    }

    const buffer = Buffer.from(await blob.arrayBuffer());
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${article.id}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao servir PDF' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const { id } = await context.params;
    const current = await getArticleById(supabase, user.id, id);
    if (!current) {
      return NextResponse.json({ error: 'Artigo não encontrado.' }, { status: 404 });
    }

    const contentType = request.headers.get('content-type') || '';
    let buffer: Buffer;
    let pdfPath = `${user.id}/${id}.pdf`;

    if (contentType.includes('application/json')) {
      const body = (await request.json()) as { storagePath?: string };
      const storagePath = body.storagePath?.trim() || '';
      if (!storagePath || !storagePath.startsWith(`${user.id}/`)) {
        return NextResponse.json({ error: 'Caminho de PDF inválido.' }, { status: 400 });
      }
      const { data: blob, error: dlErr } = await supabase.storage
        .from('article-pdfs')
        .download(storagePath);
      if (dlErr || !blob) {
        throw new Error(`Erro ao baixar PDF do Storage: ${dlErr?.message || 'arquivo ausente'}`);
      }
      pdfPath = storagePath;
      buffer = Buffer.from(await blob.arrayBuffer());
    } else {
      const form = await request.formData();
      const file = form.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'Arquivo PDF obrigatório.' }, { status: 400 });
      }

      buffer = Buffer.from(await file.arrayBuffer());

      const { error: uploadErr } = await supabase.storage
        .from('article-pdfs')
        .upload(pdfPath, buffer, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (uploadErr) {
        throw new Error(`Erro no Storage: ${uploadErr.message}`);
      }
    }

    const extracted = await extractTextFromPdfBuffer(buffer);
    const nextAbstract =
      current.abstract || (extracted.fullText ? extracted.fullText.slice(0, 1200) : null);

    const { vector } = await embedText(
      `${current.title}\n${current.concepts.join(' ')}\n${(extracted.fullText || nextAbstract || '').slice(0, 4000)}`,
      { preferFastLocal: true }
    );

    await supabase
      .from('articles')
      .update({
        pdf_path: pdfPath,
        full_text: extracted.fullText || null,
        abstract: nextAbstract,
        embedding_json: vector,
        oa_status: current.oaStatus || 'local-attached',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user.id)
      .eq('id', id);

    const updated = await getArticleById(supabase, user.id, id);
    return NextResponse.json({ article: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao anexar PDF' },
      { status: 500 }
    );
  }
}
