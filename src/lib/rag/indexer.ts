import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_METHODOLOGY_CONTENT,
  DEFAULT_METHODOLOGY_FILENAME,
} from './default-methodology';
import { embedText } from './embeddings';
import { extractTextFromPdfBuffer } from './pdf-extract';

interface TextChunk {
  index: number;
  pageHint: string | null;
  content: string;
}

export function splitIntoChunks(
  rawText: string,
  chunkSize = 900,
  overlap = 150
): TextChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized.split(/\n{2,}/);
  const chunks: TextChunk[] = [];
  let current = '';
  let currentPage: string | null = null;

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed.length >= 25) {
      chunks.push({ index: chunks.length, pageHint: currentPage, content: trimmed });
    }
  };

  for (const para of paragraphs) {
    const pageMatch = para.match(/\[P[áa]gina\s+(\d+)\]/i);
    if (pageMatch) currentPage = `p. ${pageMatch[1]}`;

    const cleanPara = para.trim();
    if (!cleanPara) continue;

    if ((current + '\n\n' + cleanPara).length <= chunkSize) {
      current = current ? `${current}\n\n${cleanPara}` : cleanPara;
    } else {
      if (current) {
        pushCurrent();
        const tail = current.slice(Math.max(0, current.length - overlap));
        current = `${tail}\n\n${cleanPara}`;
      } else {
        current = cleanPara;
      }

      while (current.length > chunkSize * 1.4) {
        chunks.push({
          index: chunks.length,
          pageHint: currentPage,
          content: current.slice(0, chunkSize).trim(),
        });
        current = current.slice(chunkSize - overlap);
      }
    }
  }

  pushCurrent();
  return chunks;
}

export async function indexMethodologyDocument(params: {
  supabase: SupabaseClient;
  userId: string;
  filename: string;
  content: string;
  storagePath?: string | null;
  fileHash?: string;
}): Promise<{ docId: string; chunkCount: number }> {
  const { supabase, userId, filename, content, storagePath } = params;
  const fileHash =
    params.fileHash ||
    crypto.createHash('sha256').update(content, 'utf-8').digest('hex');
  const chunks = splitIntoChunks(content);
  const now = new Date().toISOString();

  const { data: docRow, error: docError } = await supabase
    .from('methodology_docs')
    .upsert(
      {
        user_id: userId,
        filename,
        storage_path: storagePath ?? null,
        file_hash: fileHash,
        char_count: content.length,
        chunk_count: chunks.length,
        indexed_at: now,
      },
      { onConflict: 'user_id,filename' }
    )
    .select('id')
    .single();

  if (docError || !docRow) {
    throw new Error(`Erro ao salvar documento metodológico: ${docError?.message}`);
  }

  const docId = String(docRow.id);

  // Replace existing chunks for this document
  await supabase.from('methodology_chunks').delete().eq('doc_id', docId);

  if (chunks.length > 0) {
    const chunkRows = [];
    for (const chunk of chunks) {
      const { vector } = await embedText(chunk.content, { preferFastLocal: true });
      chunkRows.push({
        user_id: userId,
        doc_id: docId,
        filename,
        chunk_index: chunk.index,
        page_hint: chunk.pageHint,
        content: chunk.content,
        embedding_json: vector,
      });
    }
    const { error: chunkErr } = await supabase
      .from('methodology_chunks')
      .insert(chunkRows);
    if (chunkErr) {
      throw new Error(`Erro ao indexar trechos metodológicos: ${chunkErr.message}`);
    }
  }

  return { docId, chunkCount: chunks.length };
}

export async function ensureDefaultMethodologyIndexed(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const { count } = await supabase
    .from('methodology_docs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if ((count ?? 0) === 0) {
    await indexMethodologyDocument({
      supabase,
      userId,
      filename: DEFAULT_METHODOLOGY_FILENAME,
      content: DEFAULT_METHODOLOGY_CONTENT,
      storagePath: null,
    });
  }
}

export async function reindexAllMethodologyFromStorage(
  supabase: SupabaseClient,
  userId: string,
  force = false
): Promise<{
  indexed: number;
  skipped: number;
  removed: number;
  totalDocs: number;
  totalChunks: number;
}> {
  let indexed = 0;
  let skipped = 0;

  // Ensure default guide exists if no docs yet
  const { data: existingDocs } = await supabase
    .from('methodology_docs')
    .select('id, filename, storage_path, file_hash')
    .eq('user_id', userId);

  const docsList = existingDocs || [];
  const hasDefault = docsList.some((d) => d.filename === DEFAULT_METHODOLOGY_FILENAME);
  if (!hasDefault || (force && docsList.every((d) => !d.storage_path))) {
    await indexMethodologyDocument({
      supabase,
      userId,
      filename: DEFAULT_METHODOLOGY_FILENAME,
      content: DEFAULT_METHODOLOGY_CONTENT,
      storagePath: null,
    });
    indexed++;
  }

  // Scan user's folder inside methodology-files bucket
  const { data: storageFiles } = await supabase.storage
    .from('methodology-files')
    .list(userId, { limit: 100 });

  for (const sf of storageFiles || []) {
    if (!sf.name || sf.name.startsWith('.')) continue;
    const storagePath = `${userId}/${sf.name}`;
    const existing = docsList.find((d) => d.filename === sf.name);
    if (existing && !force) {
      skipped++;
      continue;
    }

    const { data: blob } = await supabase.storage
      .from('methodology-files')
      .download(storagePath);
    if (!blob) continue;

    const buffer = Buffer.from(await blob.arrayBuffer());
    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
    let text = '';
    if (sf.name.toLowerCase().endsWith('.pdf')) {
      const extracted = await extractTextFromPdfBuffer(buffer);
      text = extracted.fullText;
    } else {
      text = buffer.toString('utf-8');
    }

    if (text.trim()) {
      await indexMethodologyDocument({
        supabase,
        userId,
        filename: sf.name,
        content: text,
        storagePath,
        fileHash,
      });
      indexed++;
    }
  }

  const { count: totalDocs } = await supabase
    .from('methodology_docs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  const { count: totalChunks } = await supabase
    .from('methodology_chunks')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  return {
    indexed,
    skipped,
    removed: 0,
    totalDocs: totalDocs ?? 0,
    totalChunks: totalChunks ?? 0,
  };
}
